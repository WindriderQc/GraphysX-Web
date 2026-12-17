using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

// Compile for x86 and run beside the pinned Newton 3.14 DLL in a working copy.
internal static class SuzanneNewtonProbe
{
    private const string Library = "newton_d.dll";
    private const CallingConvention Convention = CallingConvention.Cdecl;
    private const float Tick = 1f / 60f;
    private const float Radius = .3f;
    private const float Gravity = 9.81f;
    private const float Inertia = .7f * (Radius * Radius + Radius * Radius) / 12f;
    private static bool arduino;
    private enum Material { Default, Wall, Finish, Ground, Ball, Human }

    [StructLayout(LayoutKind.Sequential)]
    private struct Vector
    {
        public float X, Y, Z;
        public Vector(float x, float y, float z) { X = x; Y = y; Z = z; }
        public float[] Array() { return new[] { X, Y, Z }; }
    }

    [UnmanagedFunctionPointer(Convention)]
    private delegate void ForceCallback(IntPtr body, float timestep, int threadIndex);
    private static readonly ForceCallback ApplyGravity = (body, delta, thread) =>
    {
        var force = new Vector(0, -Gravity, 0);
        NewtonBodyAddForce(body, ref force);
    };

    [DllImport(Library, CallingConvention = Convention)] private static extern int NewtonWorldGetVersion();
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonCreate();
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonDestroy(IntPtr world);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonSetThreadsCount(IntPtr world, int count);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonUpdate(IntPtr world, float dt);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonCreateSphere(IntPtr world, float radius, int id, IntPtr offset);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonCreateBox(IntPtr world, float x, float y, float z, int id, IntPtr offset);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonDestroyCollision(IntPtr collision);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonCreateDynamicBody(IntPtr world, IntPtr collision, float[] matrix);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodySetMaterialGroupID(IntPtr body, int group);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodySetMassMatrix(IntPtr body, float mass, float xx, float yy, float zz);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodySetVelocity(IntPtr body, ref Vector velocity);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodyGetPosition(IntPtr body, out Vector position);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodyGetVelocity(IntPtr body, out Vector velocity);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodyGetOmega(IntPtr body, out Vector omega);
    [DllImport(Library, CallingConvention = Convention)] private static extern float NewtonBodyGetLinearDamping(IntPtr body);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodyGetAngularDamping(IntPtr body, out Vector damping);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodySetForceAndTorqueCallback(IntPtr body, ForceCallback callback);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodyAddForce(IntPtr body, ref Vector force);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonBodyGetFirstContactJoint(IntPtr body);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonBodyGetNextContactJoint(IntPtr body, IntPtr joint);
    [DllImport(Library, CallingConvention = Convention)] private static extern int NewtonContactJointGetContactCount(IntPtr joint);
    [DllImport(Library, CallingConvention = Convention)] private static extern int NewtonJointIsActive(IntPtr joint);
    [DllImport(Library, CallingConvention = Convention)] private static extern int NewtonMaterialGetDefaultGroupID(IntPtr world);
    [DllImport(Library, CallingConvention = Convention)] private static extern int NewtonMaterialCreateGroupID(IntPtr world);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonMaterialSetDefaultSoftness(IntPtr world, int a, int b, float value);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonMaterialSetDefaultElasticity(IntPtr world, int a, int b, float value);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonMaterialSetDefaultFriction(IntPtr world, int a, int b, float staticFriction, float kineticFriction);

    private static IntPtr Body(IntPtr world, IntPtr shape, int group, Vector position)
    {
        var matrix = new float[] { 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, position.X, position.Y, position.Z, 1 };
        var body = NewtonCreateDynamicBody(world, shape, matrix);
        NewtonDestroyCollision(shape);
        NewtonBodySetMaterialGroupID(body, group);
        return body;
    }

    private static object Run(string name, bool wall, float tangentSpeed, bool resolveElasticityIds, float wallSpeed = 4, float wallStart = -1.3f)
    {
        var world = NewtonCreate();
        try
        {
            NewtonSetThreadsCount(world, 1);
            var defaultId = NewtonMaterialGetDefaultGroupID(world);
            NewtonMaterialSetDefaultSoftness(world, defaultId, defaultId, .05f);
            NewtonMaterialSetDefaultElasticity(world, defaultId, defaultId, .4f);
            NewtonMaterialSetDefaultFriction(world, defaultId, defaultId, 1f, .5f);

            // CLScene::loadPhysmat creates groups in this order. Elasticity
            // receives the raw enum while friction resolves the live group IDs.
            var ballId = NewtonMaterialCreateGroupID(world);
            var humanId = NewtonMaterialCreateGroupID(world);
            var finishId = NewtonMaterialCreateGroupID(world);
            var groundId = NewtonMaterialCreateGroupID(world);
            var wallId = NewtonMaterialCreateGroupID(world);
            // ArduinoGUI constructs CLSceneEditor without calling loadPhysmat.
            // Use distinct groups with untouched pairs. IDs are probe-local.
            if (!arduino)
            {
                NewtonMaterialSetDefaultElasticity(world,
                    resolveElasticityIds ? wallId : (int)Material.Wall,
                    resolveElasticityIds ? ballId : (int)Material.Ball, .3f);
                NewtonMaterialSetDefaultFriction(world, wallId, ballId, 1.1f, .8f);
            }

            var size = wall ? new Vector(1, 4, 64) : new Vector(12, 2, 12);
            var surfacePosition = wall ? new Vector(.5f, .5f, 0) : new Vector(0, -1, 0);
            var surfaceShape = NewtonCreateBox(world, size.X, size.Y, size.Z, 0, IntPtr.Zero);
            Body(world, surfaceShape, wall ? wallId : groundId, surfacePosition);
            var position = wall ? new Vector(wallStart, .5f, 0) : new Vector(0, 1.3f, 0);
            var velocity = wall ? new Vector(wallSpeed, 0, tangentSpeed) : new Vector(tangentSpeed, 0, 0);
            var ball = Body(world, NewtonCreateSphere(world, Radius, 0, IntPtr.Zero), ballId, position);
            NewtonBodySetMassMatrix(ball, 1, Inertia, Inertia, Inertia);
            NewtonBodySetVelocity(ball, ref velocity);
            if (!wall) NewtonBodySetForceAndTorqueCallback(ball, ApplyGravity);

            Vector angularDamping;
            NewtonBodyGetAngularDamping(ball, out angularDamping);
            var damping = new { linear = NewtonBodyGetLinearDamping(ball), angular = angularDamping.Array() };
            var samples = new List<object>();
            for (var step = 0; step <= 72; step++)
            {
                if (step > 0) NewtonUpdate(world, Tick);
                Vector p, v, omega;
                NewtonBodyGetPosition(ball, out p);
                NewtonBodyGetVelocity(ball, out v);
                NewtonBodyGetOmega(ball, out omega);
                int contacts = 0;
                for (var joint = NewtonBodyGetFirstContactJoint(ball); joint != IntPtr.Zero;
                    joint = NewtonBodyGetNextContactJoint(ball, joint))
                {
                    if (NewtonJointIsActive(joint) != 0) contacts += NewtonContactJointGetContactCount(joint);
                }
                samples.Add(new { step, position = p.Array(), velocity = v.Array(), omega = omega.Array(), contacts });
            }
            return new
            {
                name, wall, resolveElasticityIds, damping,
                initialPosition = position.Array(), initialVelocity = velocity.Array(),
                surfacePosition = surfacePosition.Array(), surfaceSize = size.Array(), gravity = wall ? 0 : Gravity,
                groups = new { @default = defaultId, ball = ballId, human = humanId, finish = finishId, ground = groundId, wall = wallId },
                samples
            };
        }
        finally { NewtonDestroy(world); }
    }

    private static void Main(string[] args)
    {
        arduino = Array.IndexOf(args, "--arduino") >= 0;
        var version = NewtonWorldGetVersion();
        if (version != 314) throw new InvalidOperationException("Expected the archived Newton 3.14 build.");
        var cases = new[]
        {
            Run("floor", false, 0, false), Run("floor-oblique", false, 2.5f, false),
            Run("wall", true, 0, false), Run("wall-oblique", true, 2.5f, false),
            Run("wall-glancing", true, 16, false, 1.15f, -.7f),
            Run("floor-resolved-id-control", false, 0, true), Run("wall-resolved-id-control", true, 0, true)
        };
        if (arduino)
        {
            Array.Resize(ref cases, 5);
            Console.WriteLine(new JavaScriptSerializer().Serialize(new { host = "ArduinoGUI", version, radius = Radius, inertia = Inertia, dt = Tick, cases }));
        }
        else
            Console.WriteLine(new JavaScriptSerializer().Serialize(new { version, radius = Radius, inertia = Inertia, dt = Tick, cases }));
    }
}
