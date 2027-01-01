using System;
using System.ComponentModel;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;

internal static class ArchiveHostProbe {
    [StructLayout(LayoutKind.Sequential)]
    private struct Matrix {
        public float A11, A12, A13, A14;
        public float A21, A22, A23, A24;
        public float A31, A32, A33, A34;
        public float A41, A42, A43, A44;
        public float[] Values() {
            return new[] { A11, A12, A13, A14, A21, A22, A23, A24, A31, A32, A33, A34, A41, A42, A43, A44 };
        }
    }

    [StructLayout(LayoutKind.Sequential)]
    private struct Point {
        public float X, Y, Z;
    }

    [DllImport("kernel32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    private static extern IntPtr LoadLibraryExW(string file, IntPtr handle, uint flags);
    [DllImport("kernel32.dll", ExactSpelling=true, SetLastError=true)]
    private static extern IntPtr GetProcAddress(IntPtr module, string name);
    [DllImport("user32.dll", CharSet=CharSet.Unicode, SetLastError=true)]
    private static extern IntPtr CreateWindowExW(uint ex, string name, string title, uint style, int x, int y, int w, int h, IntPtr parent, IntPtr menu, IntPtr instance, IntPtr args);
    [DllImport("user32.dll")]
    private static extern bool DestroyWindow(IntPtr window);

    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate IntPtr Construct(IntPtr instance);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate void Proc(IntPtr instance);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    [return: MarshalAs(UnmanagedType.I1)]
    private delegate bool InitWindow(IntPtr instance, IntPtr window, [MarshalAs(UnmanagedType.I1)] bool hardware);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate IntPtr CreateActor(IntPtr scene, [MarshalAs(UnmanagedType.LPStr)] string name);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    [return: MarshalAs(UnmanagedType.I1)]
    private delegate bool LoadActor(IntPtr actor, [MarshalAs(UnmanagedType.LPStr)] string filename, [MarshalAs(UnmanagedType.I1)] bool textures, [MarshalAs(UnmanagedType.I1)] bool materials);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate void CreateText(IntPtr mesh, [MarshalAs(UnmanagedType.LPStr)] string text,
        [MarshalAs(UnmanagedType.LPStr)] string font, float fontSize, float extrusion, float deviation,
        [MarshalAs(UnmanagedType.I1)] bool bold, [MarshalAs(UnmanagedType.I1)] bool underline);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate IntPtr CreateBillboard(IntPtr scene, int texture, float x, float y, float z, float width, float height,
        [MarshalAs(UnmanagedType.LPStr)] string name, [MarshalAs(UnmanagedType.I1)] bool rotationAtCenter);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate int Count(IntPtr instance);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate float GetFloat(IntPtr instance);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate float AnimationLength(IntPtr actor, int animation);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate void SetBool(IntPtr instance, [MarshalAs(UnmanagedType.I1)] bool value);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    [return: MarshalAs(UnmanagedType.I1)]
    private delegate bool GetBool(IntPtr instance);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate void SetFloat(IntPtr instance, float value);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate void Pose(IntPtr actor, float x, float y, float z);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate IntPtr ReadPose(IntPtr mesh, out Point result);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate IntPtr DuplicateMesh(IntPtr mesh, [MarshalAs(UnmanagedType.LPStr)] string name, [MarshalAs(UnmanagedType.I1)] bool shared);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate void SetAlphaTest(IntPtr mesh, [MarshalAs(UnmanagedType.I1)] bool enabled, int reference, [MarshalAs(UnmanagedType.I1)] bool depthWrite, int group);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate void GetAlphaTest(IntPtr mesh, out byte enabled, out int reference, int group);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate void Mode(IntPtr instance, int mode);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate IntPtr Orbit(IntPtr instance, out Point result, ref Point center, float radius, float horizontal, float vertical);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate IntPtr BoneName(IntPtr actor, int index);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate IntPtr BoneMatrix(IntPtr actor, out Matrix matrix, int index, [MarshalAs(UnmanagedType.I1)] bool modelSpace);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate int ReadVertex(IntPtr mesh, int index, out float x, out float y, out float z,
        out float nx, out float ny, out float nz, out float u, out float v, out float u2, out float v2, out int color);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate void ReadTriangle(IntPtr mesh, int index, out int a, out int b, out int c, out int group);

    private static IntPtr module;
    private static T Import<T>(string name) where T : class {
        IntPtr method = GetProcAddress(module, name);
        if (method == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error(), name);
        return Marshal.GetDelegateForFunctionPointer(method, typeof(T)) as T;
    }

    private static IntPtr MeshBuilder(IntPtr scene, string name) {
        IntPtr mesh = Import<CreateActor>("?CreateMeshBuilder@CTVScene@@QAEPAVCTVMesh@@PBD@Z")(scene, name);
        if (mesh == IntPtr.Zero) throw new InvalidOperationException("Could not create " + name);
        return mesh;
    }

    private static void LibraryBush(IntPtr scene) {
        // Use the surviving Dominus tree as the probe input. The missing
        // bush1.X is a different path. Only the mesh factory is under test.
        IntPtr mesh = MeshBuilder(scene, "Bushx1");
        if (!Import<LoadActor>("?LoadXFile@CTVMesh@@QAE_NPBD_N1@Z")(mesh, "bush_01.x", true, true))
            throw new InvalidOperationException("Cannot load bush_01.x.");
        var setPosition = Import<Pose>("?SetPosition@CTVMesh@@QAEXMMM@Z");
        var duplicate = Import<DuplicateMesh>("?Duplicate@CTVMesh@@QAEPAV1@PBD_N@Z");
        Import<SetAlphaTest>("?SetAlphaTest@CTVMesh@@QAEX_NH0H@Z")(mesh, true, 128, true, -1);
        setPosition(mesh, 2, 10, 9.8f);
        Import<Pose>("?SetScale@CTVMesh@@QAEXMMM@Z")(mesh, .01f, .01f, .01f);
        IntPtr first = duplicate(mesh, "Bushx1_1", true), second = duplicate(mesh, "Bushx1_2", true);
        if (first == IntPtr.Zero || second == IntPtr.Zero) throw new InvalidOperationException("Could not duplicate the bush.");
        setPosition(first, 3, 10, 8.5f);
        setPosition(second, 4, 10, 9.5f);
        foreach (IntPtr instance in new[] { mesh, first, second }) {
            Point position, scale;
            byte enabled;
            int reference;
            Import<ReadPose>("?GetPosition@CTVMesh@@QAE?AUcTV_3DVECTOR@@XZ")(instance, out position);
            Import<ReadPose>("?GetScale@CTVMesh@@QAE?AUcTV_3DVECTOR@@XZ")(instance, out scale);
            Import<GetAlphaTest>("?GetAlphaTest@CTVMesh@@QAEXPA_NPAHH@Z")(instance, out enabled, out reference, 0);
            Console.WriteLine("bush,{0:R},{1:R},{2:R},{3:R},{4:R},{5:R},{6},{7}", position.X, position.Y, position.Z, scale.X, scale.Y, scale.Z, enabled, reference);
        }
        DumpMesh(mesh);
    }

    private static void Teapot(IntPtr scene) {
        IntPtr mesh = MeshBuilder(scene, "SourceTeapot");
        Import<Proc>("?CreateTeapot@CTVMesh@@QAEXXZ")(mesh);
        DumpMesh(mesh);
    }

    private static void BallzPositionText(IntPtr scene) {
        IntPtr mesh = MeshBuilder(scene, "BallzPositionText");
        Import<CreateText>("?Create3DText@CTVMesh@@QAEXPBD0MMM_N1@Z")(mesh,
            "POS: 0, 10, 0", "Times New Roman", 32, 0.2f, 0, false, false);
        DumpMesh(mesh);
    }

    private static void StockRoomPanel(IntPtr scene) {
        IntPtr mesh = Import<CreateBillboard>("?CreateBillboard@CTVScene@@QAEPAVCTVMesh@@HMMMMMPBD_N@Z")(
            scene, -1, 40, 0, 40, 8, 6, "Suzanne1.Magician", false);
        if (mesh == IntPtr.Zero) throw new InvalidOperationException("Could not create the StockRoom billboard.");
        DumpMesh(mesh);
    }

    // Replay the actor constructor from BallZ2015.bckup/Actor.cpp and compare
    // the two other X exports from the same gate family in the same engine.
    private static void GateActor(IntPtr scene, string file) {
        if (file != "Gate1.x" && file != "Suzanne1.DoorGate.x" && file != "BonedGate.x")
            throw new ArgumentException("Expected an archived gate export.");
        IntPtr actor = Import<CreateActor>("?CreateActor@CTVScene@@QAEPAVCTVActor@@PBD@Z")(scene, "Gate");
        if (actor == IntPtr.Zero || !Import<LoadActor>("?LoadXFile@CTVActor@@QAE_NPBD_N1@Z")(actor, file, true, true))
            throw new InvalidOperationException("Could not load the archived gate actor.");
        Import<Pose>("?SetScale@CTVActor@@QAEXMMM@Z")(actor, 1, 1, 1);
        Import<Pose>("?SetPosition@CTVActor@@QAEXMMM@Z")(actor, 0, 0, 0);
        Import<SetBool>("?Enable@CTVActor@@QAEX_N@Z")(actor, true);
        float speed = file == "Gate1.x" ? .005f : 1f;
        Import<SetFloat>("?PlayAnimation@CTVActor@@QAEXM@Z")(actor, speed);
        Import<SetBool>("?SetAnimationLoop@CTVActor@@QAEX_N@Z")(actor, false);
        var advance = Import<SetFloat>("?UpdateEx@CTVActor@@QAEXM@Z");
        var frame = Import<GetFloat>("?GetKeyFrame@CTVActor@@QAEMXZ");
        var finished = Import<GetBool>("?IsAnimationFinished@CTVActor@@QAE_NXZ");
        var count = Import<Count>("?GetAnimationCount@CTVActor@@QAEHXZ");
        var current = Import<Count>("?GetCurrentAnimation@CTVActor@@QAEHXZ");
        var length = Import<AnimationLength>("?GetAnimationLength@CTVActor@@QAEMH@Z");
        var bones = Import<Count>("?GetBoneCount@CTVActor@@QAEHXZ");
        var name = Import<BoneName>("?GetBoneName@CTVActor@@QAEPADH@Z");
        var matrix = Import<BoneMatrix>("?GetBoneMatrix@CTVActor@@QAE?AUcTV_3DMATRIX@@H_N@Z");
        Console.WriteLine("animation,{0},{1},{2:R},{3:R}", count(actor), current(actor), length(actor, 0), speed);
        int gate = -1;
        for (int index = 0; index < bones(actor); index++)
            if (Marshal.PtrToStringAnsi(name(actor, index)) == "GateBlock") gate = index;
        if (gate < 0) throw new InvalidOperationException("Missing GateBlock frame.");
        for (int sample = 0; sample <= 28; sample++) {
            if (sample > 0) advance(actor, 500.0f);
            Matrix pose;
            matrix(actor, out pose, gate, true);
            string[] entries = Array.ConvertAll(pose.Values(), n => n.ToString("R"));
            Console.WriteLine("sample,{0},{1:R},{2},{3}", sample * .5, frame(actor), finished(actor) ? 1 : 0, String.Join(",", entries));
        }
    }

    private static void DumpMesh(IntPtr mesh) {
        int vertices = Import<Count>("?GetVertexCount@CTVMesh@@QAEHXZ")(mesh);
        int triangles = Import<Count>("?GetTriangleCount@CTVMesh@@QAEHXZ")(mesh);
        var getVertex = Import<ReadVertex>("?GetVertex@CTVMesh@@QAEHHPAM000000000PAH@Z");
        var getTriangle = Import<ReadTriangle>("?GetTriangleInfo@CTVMesh@@QAEXHPAH000@Z");
        if (vertices <= 0 || triangles <= 0) throw new InvalidOperationException("The TV3D mesh has no geometry.");
        Console.WriteLine("mesh,{0},{1}", vertices, triangles);
        for (int i = 0; i < vertices; i++) {
            float x,y,z,nx,ny,nz,u,v,u2,v2; int color;
            getVertex(mesh, i, out x, out y, out z, out nx, out ny, out nz, out u, out v, out u2, out v2, out color);
            Console.WriteLine("v,{0:R},{1:R},{2:R},{3:R},{4:R},{5:R},{6:R},{7:R}", x,y,z,nx,ny,nz,u,v);
        }
        for (int i = 0; i < triangles; i++) {
            int a,b,c,group;
            getTriangle(mesh, i, out a, out b, out c, out group);
            Console.WriteLine("t,{0},{1},{2},{3}", a,b,c,group);
        }
    }

    private static void TvmPose(IntPtr scene, string filename) {
        var mesh = MeshBuilder(scene, filename);
        if (!Import<LoadActor>("?LoadTVM@CTVMesh@@QAE_NPBD_N1@Z")(mesh, filename, true, true))
            throw new InvalidOperationException("Could not load " + filename);
        Point position, rotation, scale;
        Import<ReadPose>("?GetPosition@CTVMesh@@QAE?AUcTV_3DVECTOR@@XZ")(mesh, out position);
        Import<ReadPose>("?GetRotation@CTVMesh@@QAE?AUcTV_3DVECTOR@@XZ")(mesh, out rotation);
        Import<ReadPose>("?GetScale@CTVMesh@@QAE?AUcTV_3DVECTOR@@XZ")(mesh, out scale);
        Console.WriteLine("pose,{0},{1:R},{2:R},{3:R},{4:R},{5:R},{6:R},{7:R},{8:R},{9:R}", filename,
            position.X, position.Y, position.Z, rotation.X, rotation.Y, rotation.Z, scale.X, scale.Y, scale.Z);
        DumpMesh(mesh);
    }

    private static void Room2Camera() {
        IntPtr engine = Marshal.AllocHGlobal(4), math = Marshal.AllocHGlobal(4);
        Import<Construct>("??0CTVEngine@@QAE@XZ")(engine);
        Import<Construct>("??0CTVMathLibrary@@QAE@XZ")(math);
        try {
            Import<Mode>("?SetAngleSystem@CTVEngine@@QAEXW4cCONST_TV_ANGLE@@@Z")(engine, 1);
            var orbit = Import<Orbit>("?MoveAroundPoint@CTVMathLibrary@@QAE?AUcTV_3DVECTOR@@PAU2@MMM@Z");
            var center = new Point { Y = 20 };
            Console.WriteLine("yawDegrees,x,y,z");
            foreach (float angle in new[] { 0.01f, 30.01f, -29.99f, 90f, 180f, 270f }) {
                Point position;
                orbit(math, out position, ref center, 50, angle, 0);
                Console.WriteLine("{0:R},{1:R},{2:R},{3:R}", angle, position.X, position.Y, position.Z);
            }
        } finally {
            Import<Proc>("??1CTVMathLibrary@@QAE@XZ")(math);
            Import<Proc>("??1CTVEngine@@QAE@XZ")(engine);
            Marshal.FreeHGlobal(math);
            Marshal.FreeHGlobal(engine);
        }
    }

    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate IntPtr GetPointer(IntPtr instance);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate void RotateMesh(IntPtr camera, IntPtr mesh, [MarshalAs(UnmanagedType.I1)] bool add, float angle, float distance, float height);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate float Timer(IntPtr engine);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate int Clear(IntPtr engine, [MarshalAs(UnmanagedType.I1)] bool depthOnly);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate int Present(IntPtr engine);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate int CreateBox(IntPtr mesh, float x, float y, float z, [MarshalAs(UnmanagedType.I1)] bool center);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    private delegate void Chase(IntPtr camera, IntPtr mesh, ref Point offset, ref Point aim, float speed,
        [MarshalAs(UnmanagedType.I1)] bool progressive, float maximum, float minimum,
        [MarshalAs(UnmanagedType.I1)] bool clock, [MarshalAs(UnmanagedType.I1)] bool lockUp);

    private static void CameraProbe(IntPtr engine, IntPtr scene, string mode, int delay) {
        var camera = Import<GetPointer>("?GetCamera@CTVScene@@QAEPAVCTVCamera@@XZ")(scene);
        var position = Import<ReadPose>("?GetPosition@CTVCamera@@QAE?AUcTV_3DVECTOR@@XZ");
        var target = Import<ReadPose>("?GetLookAt@CTVCamera@@QAE?AUcTV_3DVECTOR@@XZ");
        var set = Import<Pose>("?SetPosition@CTVCamera@@QAEXMMM@Z");
        var aim = Import<Pose>("?SetLookAt@CTVCamera@@QAEXMMM@Z");
        var move = Import<RotateMesh>("?RotateAroundMesh@CTVCamera@@QAEXPAVCTVMesh@@_NMMM@Z");
        var chase = Import<Chase>("?ChaseCamera@CTVCamera@@QAEXPAVCTVMesh@@PAUcTV_3DVECTOR@@1M_NMM22@Z");
        var clear = Import<Clear>("?Clear@CTVEngine@@QAEH_N@Z");
        var present = Import<Present>("?RenderToScreen@CTVEngine@@QAEHXZ");
        var elapsed = Import<Timer>("?TimeElapsed@CTVEngine@@QAEMXZ");
        var mesh = MeshBuilder(scene, "CameraAim");

        var place = Import<Pose>("?SetPosition@CTVMesh@@QAEXMMM@Z");
        bool movingSky = mode == "sky-tour";
        bool cubx = mode == "cubx-camera";
        bool zoom = mode == "sky-zoom";
        bool flight = mode == "atmel-flight";
        if (flight) {
            if (!Import<LoadActor>("?LoadTVM@CTVMesh@@QAE_NPBD_N1@Z")(mesh, "Airplane.tvm", false, false)) throw new InvalidOperationException("Missing FlightX mesh.");
            set(camera, 400, 250, -2000);
            aim(camera, 0, 200, 0);
        } else if (cubx) {
            if (!Import<LoadActor>("?LoadTVM@CTVMesh@@QAE_NPBD_N1@Z")(mesh, "CubXMesh.tvm", false, false)) throw new InvalidOperationException("Missing CubX mesh.");
            place(mesh, -400, 500, 0);
            set(camera, 400, 250, -2000);
            aim(camera, 0, 200, 0);
        } else if (zoom) {
            Import<CreateBox>("?CreateBox@CTVMesh@@QAEHMMM_N@Z")(mesh, 50, 50, 50, false);
            place(mesh, 125, 0, 0);
            set(camera, 150, 200, 500);
            aim(camera, 0, 0, 0);
        } else {
            Import<CreateBox>("?CreateBox@CTVMesh@@QAEHMMM_N@Z")(mesh, 10, 10, 10, false);
            place(mesh, 10, 0, 10);
            set(camera, 1000, 5, 0);
            aim(camera, 0, 3, 0);
        }
        // Warm up the device before measuring the first active update.
        for (int i = 0; i < 3; i++) {
            clear(engine, false);
            present(engine);
        }
        Console.WriteLine("frame,ms,angle,x,y,z,ax,ay,az");
        var zero = new Point();
        float skyAngle = 0;
        var planeOffset = new Point { Y = 250, Z = -800 };
        for (int i = 0; i <= (zoom ? 240 : flight ? 8 : 72); i++) {
            System.Threading.Thread.Sleep(delay);
            clear(engine, false);
            float ms = elapsed(engine);
            float degrees = cubx ? 5 : 25;
            if (movingSky) {
                if (i > 0) skyAngle += 0.1f;
                degrees = skyAngle;
            }
            if (i > 0) {
                if (flight) {
                    place(mesh, 10 * i, 50, 120 * i);
                    degrees = (i - 1) * 15;
                    Import<Pose>("?SetRotation@CTVMesh@@QAEXMMM@Z")(mesh, 0, degrees, 0);
                    chase(camera, mesh, ref planeOffset, ref zero, 1000, true, -1, -1, true, true);
                } else if (zoom) chase(camera, mesh, ref zero, ref zero, 2, true, -1, -1, true, true);
                else move(camera, mesh, true, degrees, cubx ? 1000 : 500, cubx ? 500 : 0);
            }
            Point eye, look;
            position(camera, out eye);
            target(camera, out look);
            Console.WriteLine("{0},{1:R},{2:R},{3:R},{4:R},{5:R},{6:R},{7:R},{8:R}",
                i, ms, degrees, eye.X, eye.Y, eye.Z, look.X, look.Y, look.Z);
            present(engine);
            if (zoom && Math.Abs(eye.X - 125) <= 25 && Math.Abs(eye.Y) <= 25 && Math.Abs(eye.Z) <= 25) break;
        }
    }

    private static int Main(string[] args) {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        string scratch = AppDomain.CurrentDomain.BaseDirectory;
        Environment.CurrentDirectory = scratch;
        module = LoadLibraryExW(Path.Combine(scratch, "TV3D65.dll"), IntPtr.Zero, 0x900);
        if (module == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        if (args.Length == 1 && args[0] == "room2-camera") {
            Room2Camera();
            return 0;
        }
        IntPtr window = CreateWindowExW(0, "STATIC", "StockRoom actor probe", 0x80000000, 0, 0, 64, 64, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
        if (window == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        IntPtr engine = Marshal.AllocHGlobal(4), scene = Marshal.AllocHGlobal(4);
        Import<Construct>("??0CTVEngine@@QAE@XZ")(engine);
        try {
            if (!Import<InitWindow>("?Init3DWindowed@CTVEngine@@QAE_NPAUHWND__@@_N@Z")(engine, window, false)) throw new InvalidOperationException("Could not initialize the hidden TV3D window.");
            Import<Construct>("??0CTVScene@@QAE@XZ")(scene);
            if (args.Length == 2 && (args[0] == "cubx-camera" || args[0] == "sky-camera" || args[0] == "sky-zoom" || args[0] == "sky-tour" || args[0] == "atmel-flight")) {
                Import<Mode>("?SetAngleSystem@CTVEngine@@QAEXW4cCONST_TV_ANGLE@@@Z")(engine, 1);
                CameraProbe(engine, scene, args[0], int.Parse(args[1]));
                Import<Proc>("??1CTVScene@@QAE@XZ")(scene);
                return 0;
            }
            if (args.Length == 2 && args[0] == "tvm-pose") {
                TvmPose(scene, args[1]);
                Import<Proc>("??1CTVScene@@QAE@XZ")(scene);
                return 0;
            }
            if (args.Length == 1 && args[0] == "library-bush") {
                LibraryBush(scene);
                Import<Proc>("??1CTVScene@@QAE@XZ")(scene);
                return 0;
            }
            if (args.Length == 1 && args[0] == "gate-mesh") {
                // Scene3D loads a CTVMesh here. The separate actor probe plays the clip.
                IntPtr mesh = MeshBuilder(scene, "BonedGate");
                if (!Import<LoadActor>("?LoadXFile@CTVMesh@@QAE_NPBD_N1@Z")(mesh, "BonedGate.x", true, true))
                    throw new InvalidOperationException("Cannot load BonedGate.x as a CTVMesh.");
                DumpMesh(mesh);
                Import<Proc>("??1CTVScene@@QAE@XZ")(scene);
                return 0;
            }
            if (args.Length == 2 && args[0] == "gate-actor") {
                GateActor(scene, args[1]);
                Import<Proc>("??1CTVScene@@QAE@XZ")(scene);
                return 0;
            }
            if (args.Length == 1 && args[0] == "teapot") {
                Teapot(scene);
                Import<Proc>("??1CTVScene@@QAE@XZ")(scene);
                return 0;
            }
            if (args.Length == 1 && args[0] == "ballz-position-text") {
                BallzPositionText(scene);
                Import<Proc>("??1CTVScene@@QAE@XZ")(scene);
                return 0;
            }
            if (args.Length == 1 && args[0] == "ballz-stockroom-panel") {
                StockRoomPanel(scene);
                Import<Proc>("??1CTVScene@@QAE@XZ")(scene);
                return 0;
            }
            IntPtr actor = Import<CreateActor>("?CreateActor@CTVScene@@QAEPAVCTVActor@@PBD@Z")(scene, "CubX");
            if (actor == IntPtr.Zero || !Import<LoadActor>("?LoadTVA@CTVActor@@QAE_NPBD_N1@Z")(actor, "CubXScreensaver.tva", false, false)) throw new InvalidOperationException("Could not load the pinned actor.");
            Import<Pose>("?SetScale@CTVActor@@QAEXMMM@Z")(actor, 0.03f, 0.03f, 0.03f);
            Import<Pose>("?SetPosition@CTVActor@@QAEXMMM@Z")(actor, 0.5f, 5.5f, 0.5f);
            var play = Import<SetFloat>("?PlayAnimation@CTVActor@@QAEXM@Z");
            var advance = Import<SetFloat>("?UpdateEx@CTVActor@@QAEXM@Z");
            var frame = Import<GetFloat>("?GetKeyFrame@CTVActor@@QAEMXZ");
            var current = Import<Count>("?GetCurrentAnimation@CTVActor@@QAEHXZ");
            var count = Import<Count>("?GetAnimationCount@CTVActor@@QAEHXZ");
            var bones = Import<Count>("?GetBoneCount@CTVActor@@QAEHXZ");
            var name = Import<BoneName>("?GetBoneName@CTVActor@@QAEPADH@Z");
            var matrix = Import<BoneMatrix>("?GetBoneMatrix@CTVActor@@QAE?AUcTV_3DMATRIX@@H_N@Z");
            play(actor, 1.0f);
            Console.WriteLine("animation,{0},{1},{2}", count(actor), current(actor), bones(actor));
            for (int sample=0; sample <= 51; sample++) {
                if (sample > 0) advance(actor, 500.0f);
                Console.WriteLine("frame,{0},{1:R}", sample*0.5, frame(actor));
                if (sample % 2 == 0) {
                    for (int i=0; i<bones(actor); i++) {
                        Matrix pose;
                        matrix(actor, out pose, i, true);
                        string node = Marshal.PtrToStringAnsi(name(actor, i));
                        string[] entries = Array.ConvertAll(pose.Values(), n => n.ToString("R"));
                        Console.WriteLine("bone,{0},{1},{2},{3}", sample*0.5, i, node, String.Join(",", entries));
                    }
                }
            }
            Import<Proc>("??1CTVScene@@QAE@XZ")(scene);
        } finally {
            Import<Proc>("??1CTVEngine@@QAE@XZ")(engine);
            Marshal.FreeHGlobal(scene);
            Marshal.FreeHGlobal(engine);
            DestroyWindow(window);
        }
        return 0;
    }
}
