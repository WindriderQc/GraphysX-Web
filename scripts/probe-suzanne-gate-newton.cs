using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;


// Build x86 beside the pinned Tech/Repos/GraphysX Newton 3.14 DLL.
// Its per-point mesh API replaces NewtonMeshAddFace in the mass-one control.
internal static class SuzanneGateProbe
{
    private const string Library = "newton_d.dll";
    private const CallingConvention Call = CallingConvention.Cdecl;
    private const float Step = 1f / 60;

    [StructLayout(LayoutKind.Sequential)]
    private struct Vec
    {
        public float X, Y, Z;
        public Vec(float x, float y, float z) { X = x; Y = y; Z = z; }
    }

    [DllImport(Library, CallingConvention = Call)] private static extern int NewtonWorldGetVersion();
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonCreate();
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonDestroy(IntPtr world);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonSetThreadsCount(IntPtr world, int count);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonUpdate(IntPtr world, float timestep);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonDestroyCollision(IntPtr collision);
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonCreateDynamicBody(IntPtr world, IntPtr collision, float[] matrix);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodySetMaterialGroupID(IntPtr body, int group);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodySetMassMatrix(IntPtr body, float mass, float ixx, float iyy, float izz);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodyGetPosition(IntPtr body, out Vec position);
    [DllImport(Library, CallingConvention = Call)] private static extern int NewtonMaterialGetDefaultGroupID(IntPtr world);
    [DllImport(Library, CallingConvention = Call)] private static extern int NewtonMaterialCreateGroupID(IntPtr world);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMaterialSetDefaultSoftness(IntPtr world, int a, int b, float value);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMaterialSetDefaultElasticity(IntPtr world, int a, int b, float value);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMaterialSetDefaultFriction(IntPtr world, int a, int b, float staticFriction, float kineticFriction);

    private static float[] Matrix(Vec p) { return new float[] { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, p.X, p.Y, p.Z, 1 }; }

    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonCreateBox(IntPtr world, float x, float y, float z, int id, IntPtr offset);
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonCreateTreeCollision(IntPtr world, int id);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonTreeCollisionBeginBuild(IntPtr tree);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonTreeCollisionAddFace(IntPtr tree, int count, float[] points, int stride, int id);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonTreeCollisionEndBuild(IntPtr tree, int optimize);
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonMeshCreate(IntPtr world);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMeshDestroy(IntPtr mesh);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMeshBeginFace(IntPtr mesh);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMeshBeginBuild(IntPtr mesh);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMeshAddPoint(IntPtr mesh, double x, double y, double z);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMeshEndBuild(IntPtr mesh);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMeshEndFace(IntPtr mesh);
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonCreateConvexHullFromMesh(IntPtr world, IntPtr mesh, float tolerance, int id);
    [UnmanagedFunctionPointer(Call)] private delegate void Force(IntPtr body, float dt, int thread);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodySetForceAndTorqueCallback(IntPtr body, Force force);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodyAddForce(IntPtr body, ref Vec force);

    private static readonly Force Gravity = (body, dt, thread) => {
        var force = new Vec(0, -9.81f, 0);
        NewtonBodyAddForce(body, ref force);
    };

    private static List<float[]> ReadFaces(string file)
    {
        var vertices = new List<float[]>();
        var faces = new List<float[]>();
        foreach (string line in File.ReadLines(file)) {
            var row = line.Split(',');
            if (row[0] == "v") vertices.Add(new[] { float.Parse(row[1]), float.Parse(row[2]), float.Parse(row[3]) });
            if (row[0] == "t") {
                var points = new float[9];
                for (int i = 0; i < 3; i++) Array.Copy(vertices[int.Parse(row[i+1])], 0, points, 3*i, 3);
                faces.Add(points);
            }
        }
        if (vertices.Count != 296 || faces.Count != 188) throw new ArgumentException("Expected BonedGate TV3D mesh.");
        return faces;
    }

    private static IntPtr Collision(IntPtr world, List<float[]> faces, bool dynamic)
    {
        if (!dynamic) {
            var tree = NewtonCreateTreeCollision(world, 666);
            NewtonTreeCollisionBeginBuild(tree);
            foreach (var face in faces) NewtonTreeCollisionAddFace(tree, 3, face, 12, 0);
            NewtonTreeCollisionEndBuild(tree, 0);
            return tree;
        }
        var mesh = NewtonMeshCreate(world);
        NewtonMeshBeginBuild(mesh);
        foreach (var face in faces) {
            NewtonMeshBeginFace(mesh);
            for (int i = 0; i < face.Length; i += 3) NewtonMeshAddPoint(mesh, face[i], face[i+1], face[i+2]);
            NewtonMeshEndFace(mesh);
        }
        NewtonMeshEndBuild(mesh);
        var hull = NewtonCreateConvexHullFromMesh(world, mesh, .05f, 666);
        NewtonMeshDestroy(mesh);
        return hull;
    }

    private static void Measure(List<float[]> faces, bool dynamic)
    {
        var world = NewtonCreate();
        try {
            NewtonSetThreadsCount(world, 1);
            int material = NewtonMaterialGetDefaultGroupID(world);
            NewtonMaterialSetDefaultSoftness(world, material, material, .05f);
            NewtonMaterialSetDefaultElasticity(world, material, material, .4f);
            NewtonMaterialSetDefaultFriction(world, material, material, 1, .5f);
            var shape = Collision(world, faces, dynamic);
            var gate = NewtonCreateDynamicBody(world, shape, Matrix(new Vec(0, 5, 15)));
            NewtonDestroyCollision(shape);
            if (dynamic) {
                float inertia = .7f * 2 / 12;
                NewtonBodySetMassMatrix(gate, 1, inertia, inertia, inertia);
                NewtonBodySetForceAndTorqueCallback(gate, Gravity);
            }
            var box = NewtonCreateBox(world, 40, 2, 40, 0, IntPtr.Zero);
            var floor = NewtonCreateDynamicBody(world, box, Matrix(new Vec(20, -1.05f, 20)));
            NewtonBodySetMaterialGroupID(floor, NewtonMaterialCreateGroupID(world));
            NewtonDestroyCollision(box);
            for (int frame = 0; frame <= 120; frame++) {
                if (frame > 0) NewtonUpdate(world, Step);
                Vec pos;
                NewtonBodyGetPosition(gate, out pos);
                if (frame % 15 == 0)
                    Console.WriteLine("{0},{1},{2:R},{3:R},{4:R}", dynamic ? "mass-1" : "mass-0", frame, pos.X, pos.Y, pos.Z);
            }
        } finally { NewtonDestroy(world); }
    }

    private static void Main(string[] args)
    {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        if (args.Length != 1 || NewtonWorldGetVersion() != 314) throw new ArgumentException("Expected Newton 3.14 and gate-mesh CSV.");
        var faces = ReadFaces(args[0]);
        Console.WriteLine("case,frame,x,y,z");
        Measure(faces, false);
        Measure(faces, true);
    }
}
