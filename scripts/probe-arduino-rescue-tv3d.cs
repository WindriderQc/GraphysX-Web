using System;
using System.Collections.Generic;
using System.ComponentModel;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;
using System.Web.Script.Serialization;

// Compile x86 beside the pinned TV3D DLL with System.Web.Extensions.dll.
// trace <Newton fixture>: call the native spline evaluator at 60 Hz.
// render: witness the real mesh clock, clamped endpoint and reset in a hidden window.
internal static class RescueTvProbe
{
    private const float Speed = 1.5f;
    private const float CatchRadius = 5f;
    private const float BelowY = -5f;
    private const float MinimumY = -7f;
    private const int RetargetUpdates = 26;
    private static readonly Vector[] Takeoff = {
        new Vector(30, .5f, 5), new Vector(30, .5f, 10),
        new Vector(32, 2, 20), new Vector(36, 4, 30)
    };

    [StructLayout(LayoutKind.Sequential)]
    private struct Vector
    {
        public float X, Y, Z;
        public Vector(float x, float y, float z) { X = x; Y = y; Z = z; }
        public float[] Array() { return new[] { X, Y, Z }; }
        public string Csv() { return string.Format(CultureInfo.InvariantCulture, "{0:R},{1:R},{2:R}", X, Y, Z); }
    }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr LoadLibraryExW(string filename, IntPtr file, uint flags);
    [DllImport("kernel32.dll", CharSet = CharSet.Ansi, ExactSpelling = true, SetLastError = true)]
    private static extern IntPtr GetProcAddress(IntPtr library, string name);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    private static extern IntPtr CreateWindowExW(uint ex, string cls, string title, uint style,
        int x, int y, int width, int height, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr args);
    [DllImport("user32.dll")] private static extern bool DestroyWindow(IntPtr window);
    [DllImport("kernel32.dll")] private static extern uint SetErrorMode(uint mode);

    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate IntPtr Construct(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate void Proc(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate int Count(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate float Scalar(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate void SetInt(IntPtr self, int value);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate void SetBool(IntPtr self, [MarshalAs(UnmanagedType.I1)] bool value);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate int AddNode(IntPtr self, ref Vector point);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate IntPtr SplinePoint(IntPtr self, out Vector result, float phase);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate IntPtr ReadPosition(IntPtr self, out Vector result);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate IntPtr CreateMesh(IntPtr self, [MarshalAs(UnmanagedType.LPStr)] string name);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate void SetVec(IntPtr self, float x, float y, float z);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate int Box(IntPtr self, float x, float y, float z, [MarshalAs(UnmanagedType.I1)] bool groups);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate void SetPath(IntPtr self, IntPtr path, [MarshalAs(UnmanagedType.I1)] bool orient);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate void SetSpeed(IntPtr self, float speed, [MarshalAs(UnmanagedType.I1)] bool constant);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate void ResetCursor(IntPtr self, float phase);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate void Smooth(IntPtr self, [MarshalAs(UnmanagedType.I1)] bool value, int frames);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate int Clear(IntPtr self, [MarshalAs(UnmanagedType.I1)] bool depthOnly);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] private delegate void Render(IntPtr self, [MarshalAs(UnmanagedType.I1)] bool sort, [MarshalAs(UnmanagedType.I1)] bool update);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    [return: MarshalAs(UnmanagedType.I1)] private delegate bool InitWindow(IntPtr self, IntPtr window, [MarshalAs(UnmanagedType.I1)] bool hardware);

    private static IntPtr library;

    private static T Api<T>(string name) where T : class
    {
        IntPtr method = GetProcAddress(library, name);
        if (method == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error(), name);
        return Marshal.GetDelegateForFunctionPointer(method, typeof(T)) as T;
    }

    private static IntPtr New(string type)
    {
        var instance = Marshal.AllocHGlobal(16);
        Marshal.Copy(new byte[16], 0, instance, 16);
        Api<Construct>("??0" + type + "@@QAE@XZ")(instance);
        return instance;
    }

    private static void Destroy(string type, IntPtr instance)
    {
        Api<Proc>("??1" + type + "@@QAE@XZ")(instance);
        Marshal.FreeHGlobal(instance);
    }

    private static void AppendNode(IntPtr path, Vector point)
    {
        Api<AddNode>("?AddPathNode@CTVPath@@QAEHPAUcTV_3DVECTOR@@@Z")(path, ref point);
    }

    private static void ResetTakeoff(IntPtr path)
    {
        Api<Proc>("?ResetPath@CTVPath@@QAEXXZ")(path);
        Api<SetInt>("?SetPathType@CTVPath@@QAEXW4cCONST_TV_PATHTYPE@@@Z")(path, 3);
        Api<SetBool>("?EnableLooping@CTVPath@@QAEX_N@Z")(path, false);
        foreach (var node in Takeoff) AppendNode(path, node);
    }

    private static Vector Read(IntPtr mesh)
    {
        Vector result;
        Api<ReadPosition>("?GetPosition@CTVMesh@@QAE?AUcTV_3DVECTOR@@XZ")(mesh, out result);
        return result;
    }

    private static Vector Sample(IntPtr path, float phase)
    {
        Vector result;
        Api<SplinePoint>("?GetSplinePoint@CTVPath@@QAE?AUcTV_3DVECTOR@@M@Z")(path, out result, phase);
        return result;
    }

    private static Vector FromArray(object[] point)
    {
        return new Vector(Convert.ToSingle(point[0]), Convert.ToSingle(point[1]), Convert.ToSingle(point[2]));
    }

    private static object Trace(IntPtr path, Vector[] fall, bool bounded)
    {
        var nodes = Api<Count>("?GetNodeCount@CTVPath@@QAEHXZ");
        int belowMinimum = Array.FindIndex(fall, p => p.Y < MinimumY);
        if (belowMinimum < 0) throw new InvalidOperationException("No bounded fall witness");

        var plane = Takeoff[0];
        var starts = new List<int>();
        var retargets = new List<int>();
        var catches = new List<object>();
        var poses = new List<object>();
        int updates = 0, completed = 0, fallIndex = 0;
        bool active = false;
        float phase = 0;

        // Reproduce the update in BallZScreen and goCatch in Airplane.cpp.
        // At 60 updates/s the native mesh clock advances by 1.5 / 60 nodes.
        // The bounded trial repeats with a second falling target at the west edge.
        for (int tick = 1; tick <= 1200; tick++)
        {
            if (!bounded && fallIndex >= fall.Length) break;
            var ball = fall[bounded ? Math.Min(fallIndex, belowMinimum) : fallIndex];
            if (bounded && ball.Y < MinimumY) ball.Y = MinimumY;
            if (bounded && completed > 0)
            {
                ball.X -= 24;
                ball.Z += 10;
            }

            bool started = false, retargeted = false, caught = false;
            if (ball.Y < BelowY)
            {
                if (!active)
                {
                    ResetTakeoff(path);
                    AppendNode(path, ball);
                    phase = 0;
                    active = true;
                    started = true;
                    starts.Add(tick);
                }
                else
                {
                    float dx = plane.X - ball.X, dy = plane.Y - ball.Y, dz = plane.Z - ball.Z;
                    float distance = (float)Math.Sqrt(dx * dx + dy * dy + dz * dz);
                    if (distance <= CatchRadius)
                    {
                        active = false;
                        caught = true;
                        completed++;
                        phase = 0;
                        catches.Add(new { tick, distance, position = plane.Array(), target = ball.Array() });
                        // CTVMesh::ResetPath(0) rewinds at the next render even at speed zero.
                        plane = Sample(path, phase);
                    }
                    else if (++updates == RetargetUpdates)
                    {
                        AppendNode(path, ball);
                        updates = 0;
                        retargets.Add(tick);
                        retargeted = true;
                    }
                }
            }

            if (active)
            {
                if (!started) phase = Math.Min(nodes(path) - 1, phase + Speed / 60f);
                plane = Sample(path, phase);
            }
            if (tick % 20 == 0 || started || retargeted || caught)
                poses.Add(new { tick, ball = ball.Array(), plane = plane.Array(), active, completed });
            if (caught && bounded)
            {
                if (completed == 2) break;
                fallIndex = 0;
            }
            else fallIndex++;
        }

        return new { bounded, starts, retargets, catches, poses, completed };
    }

    private static void RunTrace(IntPtr path, string fallFile)
    {
        var json = new JavaScriptSerializer();
        var root = (Dictionary<string, object>)json.DeserializeObject(File.ReadAllText(fallFile));
        var rescue = (Dictionary<string, object>)root["rescue"];
        var fall = Array.ConvertAll((object[])rescue["fall"], value => FromArray((object[])value));
        var runs = new[] { Trace(path, fall, false), Trace(path, fall, true) };
        Console.WriteLine(json.Serialize(new { tickHz = 60, runs }));
    }

    private static void RenderReset(IntPtr engine, IntPtr path)
    {
        IntPtr window = CreateWindowExW(0, "STATIC", "Rescue TV3D probe", 0x80000000,
            0, 0, 320, 240, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
        if (window == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        try
        {
            if (!Api<InitWindow>("?Init3DWindowed@CTVEngine@@QAE_NPAUHWND__@@_N@Z")(engine, window, true))
                throw new InvalidOperationException("TV3D init failed");
            Api<Smooth>("?EnableSmoothTime@CTVEngine@@QAEX_NH@Z")(engine, false, 10);
            var scene = New("CTVScene");
            try
            {
                var mesh = Api<CreateMesh>("?CreateMeshBuilder@CTVScene@@QAEPAVCTVMesh@@PBD@Z")(scene, "rescue");
                Api<Box>("?CreateBox@CTVMesh@@QAEHMMM_N@Z")(mesh, .5f, .5f, .5f, false);
                Api<SetVec>("?SetPosition@CTVMesh@@QAEXMMM@Z")(mesh, 30, .5f, 5);
                ResetTakeoff(path);
                Api<SetPath>("?SetPath@CTVMesh@@QAEXPAVCTVPath@@_N@Z")(mesh, path, true);
                var setSpeed = Api<SetSpeed>("?SetPathSpeed@CTVMesh@@QAEXM_N@Z");
                setSpeed(mesh, Speed, true);
                AppendNode(path, new Vector(10, -6, 9));
                setSpeed(mesh, Speed, false);
                var clear = Api<Clear>("?Clear@CTVEngine@@QAEH_N@Z");
                var render = Api<Render>("?RenderAll@CTVScene@@QAEX_N0@Z");
                var present = Api<Count>("?RenderToScreen@CTVEngine@@QAEHXZ");
                var elapsed = Api<Scalar>("?AccurateTimeElapsed@CTVEngine@@QAEMXZ");
                for (int i = 0; i < 200; i++)
                {
                    Thread.Sleep(16);
                    clear(engine, false);
                    render(scene, true, true);
                    present(engine);
                    Console.WriteLine("render,{0},{1:R},{2}", i, elapsed(engine), Read(mesh).Csv());
                }
                Console.WriteLine("before-reset," + Read(mesh).Csv());
                setSpeed(mesh, 0, false);
                Api<ResetCursor>("?ResetPath@CTVMesh@@QAEXM@Z")(mesh, 0);
                Console.WriteLine("after-reset," + Read(mesh).Csv());
                clear(engine, false);
                render(scene, true, true);
                present(engine);
                Console.WriteLine("after-render," + Read(mesh).Csv());
            }
            finally { Destroy("CTVScene", scene); }
        }
        finally { DestroyWindow(window); }
    }

    private static void Main(string[] args)
    {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        SetErrorMode(3);
        library = LoadLibraryExW(Path.Combine(AppDomain.CurrentDomain.BaseDirectory, "TV3D65.dll"), IntPtr.Zero, 0x900);
        if (library == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        var engine = New("CTVEngine");
        var path = New("CTVPath");
        try
        {
            if (args.Length == 2 && args[0] == "trace") RunTrace(path, args[1]);
            else if (args.Length == 1 && args[0] == "render") RenderReset(engine, path);
            else throw new ArgumentException("Usage: trace <Newton fixture> | render");
        }
        finally
        {
            Destroy("CTVPath", path);
            Destroy("CTVEngine", engine);
        }
    }
}
