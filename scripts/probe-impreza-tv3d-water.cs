// Run from a scratch directory with the pinned TV3D65/D3DX DLLs and the three selector media.
// Capture the D3D backbuffer directly: CTVEngine::Screenshot reads the desktop front buffer.
using System;
using System.ComponentModel;
using System.Diagnostics;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Threading;

internal static class ImprezaWaterProbe
{
    [StructLayout(LayoutKind.Sequential)]
    struct Point { public float X, Y, Z; public Point(float x, float y, float z) { X = x; Y = y; Z = z; } }

    [StructLayout(LayoutKind.Sequential)]
    struct Plane { public Point Normal; public float Distance; }

    [DllImport("kernel32.dll", CharSet = CharSet.Unicode, SetLastError = true)]
    static extern IntPtr LoadLibraryExW(string path, IntPtr file, uint flags);
    [DllImport("kernel32.dll", CharSet = CharSet.Ansi, ExactSpelling = true, SetLastError = true)]
    static extern IntPtr GetProcAddress(IntPtr library, string name);
    [DllImport("d3dx9_42.dll", CharSet = CharSet.Unicode, ExactSpelling = true)]
    static extern int D3DXSaveSurfaceToFileW(string filename, int format, IntPtr surface, IntPtr palette, IntPtr rectangle);
    [DllImport("kernel32.dll")] static extern uint SetErrorMode(uint mode);
    [DllImport("user32.dll", CharSet = CharSet.Unicode, ExactSpelling = true, SetLastError = true)]
    static extern IntPtr CreateWindowExW(uint ex, string cls, string title, uint style, int x, int y, int width, int height,
        IntPtr parent, IntPtr menu, IntPtr instance, IntPtr args);
    [DllImport("user32.dll")] static extern bool DestroyWindow(IntPtr window);

    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate IntPtr Construct(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void Procedure(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate IntPtr Pointer(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate int Integer(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate float Scalar(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate float Height(IntPtr self, float x, float z);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    [return: MarshalAs(UnmanagedType.I1)] delegate bool HeightArray(IntPtr self, int x, int z, int width, int depth, IntPtr values);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void SetInt(IntPtr self, int value);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void SetPair(IntPtr self, int a, int b);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void SetTriple(IntPtr self, int a, int b, int c);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void SetVec(IntPtr self, float x, float y, float z);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void SetRgba(IntPtr self, float r, float g, float b, float a);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void SetFlag(IntPtr self, [MarshalAs(UnmanagedType.I1)] bool enabled);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void SetFile(IntPtr self, [MarshalAs(UnmanagedType.LPStr)] string filename);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate IntPtr NamedPointer(IntPtr self, [MarshalAs(UnmanagedType.LPStr)] string name);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate int NamedInt(IntPtr self, [MarshalAs(UnmanagedType.LPStr)] string name);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void SaveImage(IntPtr self, [MarshalAs(UnmanagedType.LPStr)] string filename, int format);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    [return: MarshalAs(UnmanagedType.I1)] delegate bool Init(IntPtr self, IntPtr window, [MarshalAs(UnmanagedType.I1)] bool hardware);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    [return: MarshalAs(UnmanagedType.I1)] delegate bool Begin(IntPtr self, [MarshalAs(UnmanagedType.I1)] bool clearDepthOnly);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    [return: MarshalAs(UnmanagedType.I1)] delegate bool End(IntPtr self);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate int Clear(IntPtr self, [MarshalAs(UnmanagedType.I1)] bool clearDepthOnly);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate IntPtr Surface(IntPtr self, int w, int h, int format,
        [MarshalAs(UnmanagedType.I1)] bool depth, [MarshalAs(UnmanagedType.I1)] bool useBuffer, float scale, IntPtr name);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate int LoadTexture(IntPtr self, [MarshalAs(UnmanagedType.LPStr)] string filename,
        [MarshalAs(UnmanagedType.LPStr)] string name, int w, int h, int key, [MarshalAs(UnmanagedType.I1)] bool filter);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate int LoadDudv(IntPtr self, [MarshalAs(UnmanagedType.LPStr)] string filename,
        [MarshalAs(UnmanagedType.LPStr)] string name, int w, int h, float amplitude, [MarshalAs(UnmanagedType.I1)] bool decreaseMips);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    [return: MarshalAs(UnmanagedType.I1)] delegate bool SaveTexture(IntPtr self, int id, [MarshalAs(UnmanagedType.LPStr)] string filename, int format);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate int Floor(IntPtr self, int texture, float x1, float z1,
        float x2, float z2, float height, float repeatU, float repeatV, [MarshalAs(UnmanagedType.I1)] bool newGroup);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate int CreateTexture(IntPtr self, int width, int height,
        [MarshalAs(UnmanagedType.I1)] bool alpha, [MarshalAs(UnmanagedType.LPStr)] string name);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    [return: MarshalAs(UnmanagedType.I1)] delegate bool LockTexture(IntPtr self, int id, [MarshalAs(UnmanagedType.I1)] bool readOnly);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void WritePixel(IntPtr self, int id, int x, int y, int color);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void UnlockTexture(IntPtr self, int id, [MarshalAs(UnmanagedType.I1)] bool mipmaps);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate int Box(IntPtr self, float width, float height, float depth, [MarshalAs(UnmanagedType.I1)] bool groups);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void WaterEffect(IntPtr self, IntPtr mesh, IntPtr reflection,
        IntPtr refraction, int style, ref Plane plane);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void BumpAnimation(IntPtr self, IntPtr mesh,
        [MarshalAs(UnmanagedType.I1)] bool directional, float speedX, float speedZ);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)]
    [return: MarshalAs(UnmanagedType.I1)] delegate bool GenerateTerrain(IntPtr self, [MarshalAs(UnmanagedType.LPStr)] string filename,
        int precision, int chunksX, int chunksZ, float x, float y, float z, [MarshalAs(UnmanagedType.I1)] bool smooth);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void SetScale2(IntPtr self, float u, float v, int group);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void MaterialColor(IntPtr self, int id, float r, float g, float b, float a);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate int Light(IntPtr self, ref Point direction,
        float r, float g, float b, [MarshalAs(UnmanagedType.LPStr)] string name, float range);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate void ConfigureLight(IntPtr self, int id, [MarshalAs(UnmanagedType.I1)] bool managed,
        [MarshalAs(UnmanagedType.I1)] bool shadows, [MarshalAs(UnmanagedType.I1)] bool lightmap);
    [UnmanagedFunctionPointer(CallingConvention.ThisCall)] delegate int Vertex(IntPtr self, int i, out float x, out float y, out float z,
        out float nx, out float ny, out float nz, out float u, out float v, out float u2, out float v2, out int color);

    private static IntPtr library;
    private static T Api<T>(string name) where T : class
    {
        IntPtr address = GetProcAddress(library, name);
        if (address == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error(), name);
        return Marshal.GetDelegateForFunctionPointer(address, typeof(T)) as T;
    }

    private static IntPtr New(string type)
    {
        IntPtr instance = Marshal.AllocHGlobal(16);
        Marshal.Copy(new byte[16], 0, instance, 16);
        return Api<Construct>("??0" + type + "@@QAE@XZ")(instance);
    }

    private static IntPtr BoxProbe(IntPtr scene, IntPtr textures, string label, Point center, int color)
    {
        var mesh = Api<NamedPointer>("?CreateMeshBuilder@CTVScene@@QAEPAVCTVMesh@@PBD@Z")(scene, label);
        Api<Box>("?CreateBox@CTVMesh@@QAEHMMM_N@Z")(mesh, 2, 1.25f, 2, false);
        Api<SetVec>("?SetPosition@CTVMesh@@QAEXMMM@Z")(mesh, center.X, center.Y, center.Z);
        int texture = Api<CreateTexture>("?CreateTexture@CTVTextureFactory@@QAEHHH_NPBD@Z")(textures, 2, 2, true, label);
        if (!Api<LockTexture>("?LockTexture@CTVTextureFactory@@QAE_NH_N@Z")(textures, texture, false))
            throw new InvalidOperationException("Could not lock the optical witness texture");
        var write = Api<WritePixel>("?SetPixel@CTVTextureFactory@@QAEXHHHH@Z");
        for (int y = 0; y < 2; ++y)
            for (int x = 0; x < 2; ++x)
                write(textures, texture, x, y, color);
        Api<UnlockTexture>("?UnlockTexture@CTVTextureFactory@@QAEXH_N@Z")(textures, texture, false);
        Api<SetPair>("?SetTexture@CTVMesh@@QAEXHH@Z")(mesh, texture, -1);
        return mesh;
    }

    private static void SaveTerrainGrid(IntPtr land)
    {
        int width = Api<Integer>("?GetLandWidth@CTVLandscape@@QAEHXZ")(land) + 1;
        int depth = Api<Integer>("?GetLandHeight@CTVLandscape@@QAEHXZ")(land) + 1;
        if (width != 101 || depth != 101) throw new InvalidOperationException("Unexpected Garage terrain grid");
        var read = Api<HeightArray>("?GetHeightArray@CTVLandscape@@QAE_NHHHHPAM@Z");
        var values = new float[width * depth];
        var data = new byte[values.Length * sizeof(float)];
        IntPtr buffer = Marshal.AllocHGlobal(data.Length);
        try
        {
            if (!read(land, 0, 0, width, depth, buffer)) throw new InvalidOperationException("TV3D did not return the terrain heights");
            Marshal.Copy(buffer, values, 0, values.Length);
            Buffer.BlockCopy(values, 0, data, 0, data.Length);
            File.WriteAllBytes("native-terrain-f32.bin", data);
        }
        finally { Marshal.FreeHGlobal(buffer); }
        Console.WriteLine("land-grid,{0},{1}", width, depth);
    }

    private static int Main(string[] args)
    {
        SetErrorMode(3);
        Thread.CurrentThread.CurrentCulture = CultureInfo.InvariantCulture;
        Environment.CurrentDirectory = AppDomain.CurrentDomain.BaseDirectory;
        library = LoadLibraryExW(Path.Combine(Environment.CurrentDirectory, "TV3D65.dll"), IntPtr.Zero, 0x900);
        if (library == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());
        var engine = New("CTVEngine");
        var scene = IntPtr.Zero;
        var window = CreateWindowExW(0, "STATIC", "Inherited Impreza water - TV3D reference", 0x80000000,
            0, 0, 960, 640, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero, IntPtr.Zero);
        if (window == IntPtr.Zero) throw new Win32Exception(Marshal.GetLastWin32Error());

        string mode = args.Length == 0 ? "witness" : args[0];
        if (mode != "garage" && mode != "witness" && mode != "isolated")
        {
            Console.Error.WriteLine("Usage: ImprezaWaterProbe.exe [garage|witness|isolated]");
            DestroyWindow(window);
            return 2;
        }
        bool garage = mode == "garage";
        try
        {
            Api<SetFile>("?SetDebugFile@CTVEngine@@QAEXPBD@Z")(engine, mode + "-engine.log");
            Api<SetInt>("?SetAngleSystem@CTVEngine@@QAEXW4cCONST_TV_ANGLE@@@Z")(engine, 1);
            if (!Api<Init>("?Init3DWindowed@CTVEngine@@QAE_NPAUHWND__@@_N@Z")(engine, window, true))
                throw new InvalidOperationException("TV3D could not initialize its Direct3D device");
            Console.WriteLine("device,Direct3D9 HAL,960,640");
            scene = New("CTVScene");
            var textures = New("CTVTextureFactory");
            var effects = New("CTVGraphicEffect");
            var camera = Api<Pointer>("?GetCamera@CTVEngine@@QAEPAVCTVCamera@@XZ")(engine);
            Api<SetVec>("?SetViewFrustum@CTVCamera@@QAEXMMM@Z")(camera, 45, 1000, .1f);
            Api<SetRgba>("?SetBackgroundColor@CTVScene@@QAEXMMMM@Z")(scene, .18f, .25f, .34f, 1);
            if (garage)
            {
                Api<SetVec>("?SetPosition@CTVCamera@@QAEXMMM@Z")(camera, 75, 100, 50);
                Api<SetVec>("?SetLookAt@CTVCamera@@QAEXMMM@Z")(camera, 0, 0, 0);
            }
            else
            {
                Api<SetVec>("?SetPosition@CTVCamera@@QAEXMMM@Z")(camera, 65, 15, 15);
                Api<SetVec>("?SetLookAt@CTVCamera@@QAEXMMM@Z")(camera, 65, 2, -1);
            }
            var makeSurface = Api<Surface>("?CreateRenderSurfaceEx@CTVScene@@QAEPAVCTVRenderSurface@@HHW4cCONST_TV_RENDERSURFACEFORMAT@@_N1MPAD@Z");
            var reflect = makeSurface(scene, -1, -1, 0, true, true, 1, IntPtr.Zero);
            var refract = makeSurface(scene, -1, -1, 0, true, true, 1, IntPtr.Zero);
            if (reflect == IntPtr.Zero || refract == IntPtr.Zero) throw new InvalidOperationException("Missing TV3D render surfaces");
            var background = Api<SetInt>("?SetBackgroundColor@CTVRenderSurface@@QAEXH@Z");
            var blueClear = unchecked((int)0xff000030);
            background(reflect, blueClear);
            background(refract, blueClear);

            int dudv = Api<LoadDudv>("?LoadDUDVTexture@CTVTextureFactory@@QAEHPBD0HHM_N@Z")(textures,
                "distortiontexture.dds", "DUDV", -1, -1, 150, true);
            if (dudv <= 0) throw new InvalidOperationException("LoadDUDVTexture failed: " + dudv);
            bool dumpDudv = Api<SaveTexture>("?SaveTexture@CTVTextureFactory@@QAE_NHPBDW4cCONST_TV_IMAGEFORMAT@@@Z")(
                textures, dudv, mode + "-dudv.dds", 4);
            Console.WriteLine("dudv,{0},{1}", dudv, dumpDudv);

            var water = Api<NamedPointer>("?CreateMeshBuilder@CTVScene@@QAEPAVCTVMesh@@PBD@Z")(scene, "WaterMesh");
            Api<Floor>("?AddFloor@CTVMesh@@QAEHHMMMMMMM_N@Z")(water, dudv, -2048, -2048, 2048, 2048, 2, 16, 16, true);
            Api<SetPair>("?SetBlendingMode@CTVMesh@@QAEXW4cCONST_TV_BLENDINGMODE@@H@Z")(water, 1, -1);
            var plane = new Plane { Normal = new Point(0, 1, 0), Distance = -2.75f };
            Api<WaterEffect>("?SetWaterReflection@CTVGraphicEffect@@QAEXPAVCTVMesh@@PAVCTVRenderSurface@@1HPAUcTV_PLANE@@@Z")(
                effects, water, reflect, refract, 0, ref plane);
            var animation = Api<BumpAnimation>("?SetWaterReflectionBumpAnimation@CTVGraphicEffect@@QAEXPAVCTVMesh@@_NMM@Z");
            animation(effects, water, true, .5f, .5f);

            var vertex = Api<Vertex>("?GetVertex@CTVMesh@@QAEHHPAM000000000PAH@Z");
            int count = Api<Integer>("?GetVertexCount@CTVMesh@@QAEHXZ")(water);
            for (int i = 0; i < count; ++i)
            {
                float x, y, z, nx, ny, nz, u, v, u2, v2;
                int color;
                vertex(water, i, out x, out y, out z, out nx, out ny, out nz, out u, out v, out u2, out v2, out color);
                Console.WriteLine("vertex,{0},{1},{2},{3},{4},{5},{6},{7}", i, x, y, z, u, v, u2, v2);
            }

            IntPtr land = IntPtr.Zero;
            IntPtr above = IntPtr.Zero, below = IntPtr.Zero;
            if (garage)
            {
                var light = New("CTVLightEngine");
                var direction = new Point(-1, -1, 1);
                Api<SetVec>("?SetGlobalAmbient@CTVLightEngine@@QAEXMMM@Z")(light, 0, 0, 0);
                int lightId = Api<Light>("?CreateDirectionalLight@CTVLightEngine@@QAEHPAUcTV_3DVECTOR@@MMMPBDM@Z")(
                    light, ref direction, 1, 1, 1, "GlobalLight", 1);
                Api<SetFlag>("?SetSpecularLighting@CTVLightEngine@@QAEX_N@Z")(light, true);
                Api<ConfigureLight>("?SetLightProperties@CTVLightEngine@@QAEXH_N00@Z")(light, lightId, true, true, false);
                land = Api<NamedPointer>("?CreateLandscape@CTVScene@@QAEPAVCTVLandscape@@PBD@Z")(scene, "Ground");
                Api<SetInt>("?SetAffineLevel@CTVLandscape@@QAEXW4cCONST_TV_LANDSCAPE_AFFINE@@@Z")(land, 1);
                if (!Api<GenerateTerrain>("?GenerateTerrain@CTVLandscape@@QAE_NPBDW4cCONST_TV_LANDSCAPE_PRECISION@@HHMMM_N@Z")(
                    land, "height.jpg", 256, 100, 100, 0, 0, 0, true))
                    throw new InvalidOperationException("The C++ GenerateTerrain settings failed");
                Api<SetTriple>("?SetLightingMode@CTVLandscape@@QAEXW4cCONST_TV_LIGHTINGMODE@@HH@Z")(land, 2, -1, -1);
                int ground = Api<LoadTexture>("?LoadTexture@CTVTextureFactory@@QAEHPBD0HHW4cCONST_TV_COLORKEY@@_N@Z")(
                    textures, "ground.jpg", "Ground", -1, -1, 0, true);
                Api<SetPair>("?SetTexture@CTVLandscape@@QAEXHH@Z")(land, ground, -1);
                Api<SetScale2>("?SetTextureScale@CTVLandscape@@QAEXMMH@Z")(land, 10, 10, -1);
                var materials = New("CTVMaterialFactory");
                int material = Api<NamedInt>("?CreateMaterial@CTVMaterialFactory@@QAEHPBD@Z")(materials, "land");
                Api<MaterialColor>("?SetSpecular@CTVMaterialFactory@@QAEXHMMMM@Z")(materials, material, .1f, .1f, .1f, 1);
                Api<SetPair>("?SetMaterial@CTVLandscape@@QAEXHH@Z")(land, material, -1);
                Api<SetVec>("?SetPosition@CTVLandscape@@QAEXMMM@Z")(land, -50, 0, -50);
                float width = Api<Scalar>("?GetLandRealWidth@CTVLandscape@@QAEMXZ")(land);
                float depth = Api<Scalar>("?GetLandRealHeight@CTVLandscape@@QAEMXZ")(land);
                Console.WriteLine("land-size,{0},{1}", width, depth);
                SaveTerrainGrid(land);
                var height = Api<Height>("?GetHeight@CTVLandscape@@QAEMMM@Z");
                foreach (int x in new[] {-50, 0, 30, 50, 100, 500, 1000, 2000, 4000, 10000})
                    foreach (int z in new[] {-50, 0, 50, 100, 500, 1000, 2000, 4000, 10000})
                        Console.WriteLine("land-height,{0},{1},{2:R}", x, z, height(land, x, z));
            }
            else
            {
                above = BoxProbe(scene, textures, "Above water", new Point(63, 6, -1), unchecked((int)0xffff0000));
                below = BoxProbe(scene, textures, "Below water", new Point(67, 0, -1), unchecked((int)0xff00ff00));
            }

            var drawMesh = Api<Procedure>("?Render@CTVMesh@@QAEXXZ");
            var drawLand = Api<Procedure>("?Render@CTVLandscape@@QAEXXZ");
            Action<bool> draw = (optical) => {
                if (land != IntPtr.Zero) drawLand(land);
                if (!optical || mode != "isolated") drawMesh(water);
                if (above != IntPtr.Zero) drawMesh(above);
                if (below != IntPtr.Zero) drawMesh(below);
            };
            var start = Api<Begin>("?StartRender@CTVRenderSurface@@QAE_N_N@Z");
            var end = Api<End>("?EndRender@CTVRenderSurface@@QAE_NXZ");
            var clear = Api<Clear>("?Clear@CTVEngine@@QAEH_N@Z");
            var internalObjects = New("CTVInternalObjects");
            var backBuffer = Api<Pointer>("?GetBackBuffer@CTVInternalObjects@@QAEPAUIDirect3DSurface9@@XZ");
            var saveSurface = Api<SaveImage>("?SaveTexture@CTVRenderSurface@@QAEXPBDW4cCONST_TV_IMAGEFORMAT@@@Z");
            var present = Api<Integer>("?RenderToScreen@CTVEngine@@QAEHXZ");
            var watch = Stopwatch.StartNew();
            int capture = 0;
            for (int frame = 0; frame < 250 && watch.ElapsedMilliseconds < 2400; frame++)
            {
                if (!start(reflect, false)) throw new InvalidOperationException("Could not start the reflection");
                draw(true);
                if (!end(reflect)) throw new InvalidOperationException("Could not end the reflection");
                if (!start(refract, false)) throw new InvalidOperationException("Could not start the refraction");
                draw(true);
                if (!end(refract)) throw new InvalidOperationException("Could not end the refraction");
                int actualMs = (int)watch.ElapsedMilliseconds;
                bool capturing = actualMs >= 350 + capture * 500 && capture < 3;
                if (capturing && capture == 0)
                {
                    saveSurface(reflect, mode + "-reflect.png", 3);
                    saveSurface(refract, mode + "-refract.png", 3);
                }
                clear(engine, false);
                draw(false);
                if (capturing)
                {
                    var surface = backBuffer(internalObjects);
                    if (surface == IntPtr.Zero) throw new InvalidOperationException("No TV3D backbuffer");
                    int hr = D3DXSaveSurfaceToFileW(mode + "-" + capture + ".png", 3, surface, IntPtr.Zero, IntPtr.Zero);
                    if (hr < 0) Marshal.ThrowExceptionForHR(hr);
                    Console.WriteLine("capture,{0},{1},{2}", mode, capture, actualMs);
                    capture++;
                }
                present(engine);
                Thread.Sleep(12);
            }
            if (capture < 2) throw new InvalidOperationException("The native loop did not reach two captures");
            return 0;
        }
        finally
        {
            if (scene != IntPtr.Zero) Api<Procedure>("??1CTVScene@@QAE@XZ")(scene);
            Api<Procedure>("??1CTVEngine@@QAE@XZ")(engine);
            DestroyWindow(window);
        }
    }
}
