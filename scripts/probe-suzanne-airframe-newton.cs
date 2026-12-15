using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

// Build x86 and run in a scratch folder beside the pinned Newton 3.14 DLL.
internal static class SuzanneAirframeProbe
{
    private const string Library = "newton_d.dll";
    private const CallingConvention Call = CallingConvention.Cdecl;
    private const float Step = 1f / 60;
    private const float HullTolerance = .05f;

    [StructLayout(LayoutKind.Sequential)]
    private struct Vec
    {
        public float X, Y, Z;
        public Vec(float x, float y, float z) { X = x; Y = y; Z = z; }
        public float[] Array() { return new[] { X, Y, Z }; }
    }

    [UnmanagedFunctionPointer(Call)] private delegate void ReadFace(IntPtr userData, int count, IntPtr vertices, int faceId);
    [DllImport(Library, CallingConvention = Call)] private static extern int NewtonWorldGetVersion();
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonCreate();
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonDestroy(IntPtr world);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonSetThreadsCount(IntPtr world, int count);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonUpdate(IntPtr world, float timestep);
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonCreateConvexHull(IntPtr world, int count, float[] vertices, int stride, float tolerance, int shapeId, IntPtr offset);
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonCreateSphere(IntPtr world, float radius, int shapeId, IntPtr offset);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonCollisionForEachPolygonDo(IntPtr collision, float[] matrix, ReadFace callback, IntPtr userData);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonDestroyCollision(IntPtr collision);
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonCreateDynamicBody(IntPtr world, IntPtr collision, float[] matrix);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodySetMaterialGroupID(IntPtr body, int group);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodySetMassMatrix(IntPtr body, float mass, float ixx, float iyy, float izz);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodySetVelocity(IntPtr body, ref Vec velocity);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodyGetPosition(IntPtr body, out Vec position);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodyGetVelocity(IntPtr body, out Vec velocity);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodyGetOmega(IntPtr body, out Vec omega);
    [DllImport(Library, CallingConvention = Call)] private static extern float NewtonBodyGetLinearDamping(IntPtr body);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonBodyGetAngularDamping(IntPtr body, out Vec damping);
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonBodyGetFirstContactJoint(IntPtr body);
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonBodyGetNextContactJoint(IntPtr body, IntPtr joint);
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonJointGetBody0(IntPtr joint);
    [DllImport(Library, CallingConvention = Call)] private static extern IntPtr NewtonJointGetBody1(IntPtr joint);
    [DllImport(Library, CallingConvention = Call)] private static extern int NewtonJointIsActive(IntPtr joint);
    [DllImport(Library, CallingConvention = Call)] private static extern int NewtonContactJointGetContactCount(IntPtr joint);
    [DllImport(Library, CallingConvention = Call)] private static extern int NewtonMaterialGetDefaultGroupID(IntPtr world);
    [DllImport(Library, CallingConvention = Call)] private static extern int NewtonMaterialCreateGroupID(IntPtr world);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMaterialSetDefaultSoftness(IntPtr world, int a, int b, float value);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMaterialSetDefaultElasticity(IntPtr world, int a, int b, float value);
    [DllImport(Library, CallingConvention = Call)] private static extern void NewtonMaterialSetDefaultFriction(IntPtr world, int a, int b, float staticFriction, float kineticFriction);

    private static float[] Matrix(Vec p) { return new float[] { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, p.X, p.Y, p.Z, 1 }; }

    private static object Measure(float[] vertices, Vec start, Vec speed, string name)
    {
        var world = NewtonCreate();
        try
        {
            NewtonSetThreadsCount(world, 1);
            var defaultId = NewtonMaterialGetDefaultGroupID(world);
            NewtonMaterialSetDefaultSoftness(world, defaultId, defaultId, .05f);
            NewtonMaterialSetDefaultElasticity(world, defaultId, defaultId, .4f);
            NewtonMaterialSetDefaultFriction(world, defaultId, defaultId, 1, .5f);
            int ballId = NewtonMaterialCreateGroupID(world);
            NewtonMaterialCreateGroupID(world); // HUMAN
            NewtonMaterialCreateGroupID(world); // FINISH
            NewtonMaterialCreateGroupID(world); // GROUND
            int wallId = NewtonMaterialCreateGroupID(world);
            NewtonMaterialSetDefaultElasticity(world, 1, 4, .3f);
            NewtonMaterialSetDefaultFriction(world, wallId, ballId, 1.1f, .8f);

            var hull = NewtonCreateConvexHull(world, vertices.Length / 3, vertices, 12, HullTolerance, 666, IntPtr.Zero);
            if (hull == IntPtr.Zero) throw new InvalidOperationException("Newton returned no convex hull.");
            var faces = new List<float[]>();
            ReadFace read = (user, count, data, id) => {
                var values = new float[count * 3];
                Marshal.Copy(data, values, 0, values.Length);
                faces.Add(values);
            };
            NewtonCollisionForEachPolygonDo(hull, Matrix(new Vec()), read, IntPtr.Zero);
            GC.KeepAlive(read);
            var aircraft = NewtonCreateDynamicBody(world, hull, Matrix(new Vec()));
            NewtonDestroyCollision(hull);
            const float aircraftInertia = .7f * 2 * (1 + 1) / 12;
            NewtonBodySetMassMatrix(aircraft, 2, aircraftInertia, aircraftInertia, aircraftInertia);
            var sphere = NewtonCreateSphere(world, .3f, 0, IntPtr.Zero);
            var ball = NewtonCreateDynamicBody(world, sphere, Matrix(start));
            NewtonDestroyCollision(sphere);
            NewtonBodySetMaterialGroupID(ball, ballId);
            const float sphereInertia = .7f * (.3f * .3f + .3f * .3f) / 12;
            NewtonBodySetMassMatrix(ball, 1, sphereInertia, sphereInertia, sphereInertia);
            NewtonBodySetVelocity(ball, ref speed);

            Vec damping;
            NewtonBodyGetAngularDamping(aircraft, out damping);
            var samples = new List<object>();
            for (int tick = 0; tick <= 70; ++tick)
            {
                if (tick > 0) NewtonUpdate(world, Step);
                Vec ballPos, ballVel, ballSpin, planePos, planeVel, planeSpin;
                NewtonBodyGetPosition(ball, out ballPos);
                NewtonBodyGetVelocity(ball, out ballVel);
                NewtonBodyGetOmega(ball, out ballSpin);
                NewtonBodyGetPosition(aircraft, out planePos);
                NewtonBodyGetVelocity(aircraft, out planeVel);
                NewtonBodyGetOmega(aircraft, out planeSpin);
                int contacts = 0;
                for (var joint = NewtonBodyGetFirstContactJoint(ball); joint != IntPtr.Zero; joint = NewtonBodyGetNextContactJoint(ball, joint))
                    if (NewtonJointIsActive(joint) != 0 && (NewtonJointGetBody0(joint) == aircraft || NewtonJointGetBody1(joint) == aircraft))
                        contacts += NewtonContactJointGetContactCount(joint);
                samples.Add(new { tick, contacts, ball = new { position = ballPos.Array(), velocity = ballVel.Array(), omega = ballSpin.Array() },
                    aircraft = new { position = planePos.Array(), velocity = planeVel.Array(), omega = planeSpin.Array() } });
            }
            return new { name, start = start.Array(), speed = speed.Array(), faces, samples,
                damping = new { linear = NewtonBodyGetLinearDamping(aircraft), angular = damping.Array() } };
        }
        finally { NewtonDestroy(world); }
    }

    private static void Main(string[] args)
    {
        CultureInfo.CurrentCulture = CultureInfo.InvariantCulture;
        if (args.Length != 1 || NewtonWorldGetVersion() != 314)
            throw new ArgumentException("Expected Newton 3.14 and a file of native Float32 vertices.");
        byte[] positions = File.ReadAllBytes(args[0]);
        if (positions.Length != 5367 * 12)
            throw new ArgumentException("Unexpected AirplaneLP source dimensions.");
        var vertices = new float[positions.Length / 4];
        Buffer.BlockCopy(positions, 0, vertices, 0, positions.Length);
        var cases = new[] {
            Measure(vertices, new Vec(0, -.1f, -4.5f), new Vec(0, 0, 4), "longitudinal"),
            Measure(vertices, new Vec(.7f, -.1f, -4.5f), new Vec(-.35f, 0, 4), "oblique"),
        };
        Console.WriteLine(new JavaScriptSerializer().Serialize(new { version = 314, shape = "vertex-cloud-hull",
            tolerance = HullTolerance, step = Step, cases }));
    }
}
