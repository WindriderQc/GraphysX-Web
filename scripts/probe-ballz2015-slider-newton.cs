using System;
using System.Collections.Generic;
using System.Runtime.InteropServices;
using System.Web.Script.Serialization;

// Compile for x86 and run next to the archived Newton 3.14 SDK DLL.
// The archived built-in slider asserts while creating its frames. This probe
// submits the five rows from dgSlidingConstraint on an explicit frame.
internal static class Ballz2015SliderProbe
{
    private const string Dll = "newton_d.dll";
    private const CallingConvention C = CallingConvention.Cdecl;
    private const int PhysicsHz = 120;
    private const int ControlHz = 60;
    private const float Gravity = 9.81f;
    private static readonly Vector Floor = new Vector(0, -10, 9);
    private static readonly float AxisLength = (float)Math.Sqrt(13);
    private static readonly Vector Axis = new Vector(0, 2 / AxisLength, 3 / AxisLength);
    private static readonly Vector Up = new Vector(0, 3 / AxisLength, -2 / AxisLength);
    private static readonly Vector Right = new Vector(-1, 0, 0);
    private const float PinLength = 50;
    private static readonly Vector Foot = new Vector(0, -12, 9);
    private static readonly Vector FloorSize = new Vector(10, .5f, 10);
    private static readonly Vector FootSize = new Vector(3, 1, 3);

    [StructLayout(LayoutKind.Sequential)]
    private struct Vector
    {
        public float X, Y, Z;
        public Vector(float x, float y, float z) { X = x; Y = y; Z = z; }
        public float[] Values() { return new[] { X, Y, Z }; }
        public static Vector operator +(Vector a, Vector b) { return new Vector(a.X + b.X, a.Y + b.Y, a.Z + b.Z); }
        public static Vector operator -(Vector a, Vector b) { return new Vector(a.X - b.X, a.Y - b.Y, a.Z - b.Z); }
        public static Vector operator *(Vector a, float scale) { return new Vector(a.X * scale, a.Y * scale, a.Z * scale); }
        public float Dot(Vector other) { return X * other.X + Y * other.Y + Z * other.Z; }
        public Vector Rotate(float[] matrix)
        {
            return new Vector(matrix[0]*X + matrix[4]*Y + matrix[8]*Z,
                matrix[1]*X + matrix[5]*Y + matrix[9]*Z, matrix[2]*X + matrix[6]*Y + matrix[10]*Z);
        }
    }

    [UnmanagedFunctionPointer(C)] private delegate void ForceProcess(IntPtr body, float timestep, int thread);
    [UnmanagedFunctionPointer(C)] private delegate void ContactProcess(IntPtr joint, float timestep, int thread);
    [UnmanagedFunctionPointer(C)] private delegate void SubmitJoint(IntPtr joint, float timestep, int thread);
    private static readonly ForceProcess NoGravity = (body, dt, thread) => {};

    [DllImport(Dll, CallingConvention = C)] private static extern int NewtonWorldGetVersion();
    [DllImport(Dll, CallingConvention = C)] private static extern IntPtr NewtonCreate();
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonDestroy(IntPtr world);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonSetThreadsCount(IntPtr world, int count);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonUpdate(IntPtr world, float timestep);
    [DllImport(Dll, CallingConvention = C)] private static extern IntPtr NewtonCreateBox(IntPtr world, float x, float y, float z, int id, IntPtr offset);
    [DllImport(Dll, CallingConvention = C)] private static extern IntPtr NewtonCreateSphere(IntPtr world, float radius, int id, IntPtr offset);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonDestroyCollision(IntPtr collision);
    [DllImport(Dll, CallingConvention = C)] private static extern IntPtr NewtonCreateDynamicBody(IntPtr world, IntPtr collision, float[] matrix);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonBodySetMassMatrix(IntPtr body, float mass, float x, float y, float z);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonBodySetForceAndTorqueCallback(IntPtr body, ForceProcess callback);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonBodyAddForce(IntPtr body, ref Vector force);
    [DllImport(Dll, CallingConvention = C)] private static extern IntPtr NewtonConstraintCreateUserJoint(IntPtr world, int rows, SubmitJoint submit, IntPtr info, IntPtr child, IntPtr parent);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonUserJointAddLinearRow(IntPtr joint, ref Vector first, ref Vector second, ref Vector direction);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonBodyGetMatrix(IntPtr body, [Out] float[] matrix);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonBodySetVelocity(IntPtr body, ref Vector velocity);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonBodyGetPosition(IntPtr body, out Vector position);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonBodyGetVelocity(IntPtr body, out Vector velocity);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonBodyGetOmega(IntPtr body, out Vector omega);
    [DllImport(Dll, CallingConvention = C)] private static extern float NewtonBodyGetLinearDamping(IntPtr body);
    [DllImport(Dll, CallingConvention = C)] private static extern int NewtonMaterialGetDefaultGroupID(IntPtr world);
    [DllImport(Dll, CallingConvention = C)] private static extern int NewtonMaterialCreateGroupID(IntPtr world);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonBodySetMaterialGroupID(IntPtr body, int material);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonMaterialSetDefaultSoftness(IntPtr world, int a, int b, float softness);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonMaterialSetDefaultFriction(IntPtr world, int a, int b, float staticFriction, float kineticFriction);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonMaterialSetDefaultElasticity(IntPtr world, int a, int b, float restitution);
    [DllImport(Dll, CallingConvention = C)] private static extern void NewtonMaterialSetCollisionCallback(IntPtr world, int a, int b, IntPtr overlap, ContactProcess callback);
    [DllImport(Dll, CallingConvention = C)] private static extern IntPtr NewtonBodyGetFirstContactJoint(IntPtr body);
    [DllImport(Dll, CallingConvention = C)] private static extern IntPtr NewtonBodyGetNextContactJoint(IntPtr body, IntPtr joint);
    [DllImport(Dll, CallingConvention = C)] private static extern IntPtr NewtonJointGetBody0(IntPtr joint);
    [DllImport(Dll, CallingConvention = C)] private static extern IntPtr NewtonJointGetBody1(IntPtr joint);
    [DllImport(Dll, CallingConvention = C)] private static extern int NewtonContactJointGetContactCount(IntPtr joint);

    private static IntPtr Box(IntPtr world, Vector size)
    {
        return NewtonCreateBox(world, size.X, size.Y, size.Z, 0, IntPtr.Zero);
    }

    private static IntPtr Body(IntPtr world, IntPtr shape, Vector position, Vector inertiaSize, int group, float mass)
    {
        var matrix = new float[] { 1,0,0,0, 0,1,0,0, 0,0,1,0, position.X,position.Y,position.Z,1 };
        var body = NewtonCreateDynamicBody(world, shape, matrix);
        NewtonDestroyCollision(shape);
        NewtonBodySetMaterialGroupID(body, group);
        if (mass > 0)
        {
            float x = inertiaSize.X, y = inertiaSize.Y, z = inertiaSize.Z;
            float inertia = .7f * mass / 12;
            NewtonBodySetMassMatrix(body, mass, inertia * (y*y + z*z), inertia * (x*x + z*z), inertia * (x*x + y*y));
        }
        return body;
    }

    private static bool IsPair(IntPtr joint, IntPtr a, IntPtr b)
    {
        var body0 = NewtonJointGetBody0(joint);
        var body1 = NewtonJointGetBody1(joint);
        return (body0 == a && body1 == b) || (body0 == b && body1 == a);
    }

    private static void AddRow(IntPtr joint, Vector first, Vector second, Vector direction)
    {
        NewtonUserJointAddLinearRow(joint, ref first, ref second, ref direction);
    }

    private static SubmitJoint SliderRows(IntPtr platform)
    {
        var matrix = new float[16];
        return (joint, dt, thread) =>
        {
            NewtonBodyGetMatrix(platform, matrix);
            var first = new Vector(matrix[12], matrix[13], matrix[14]);
            var second = Floor + Axis * (first - Floor).Dot(Axis);
            var front = Axis.Rotate(matrix);
            var up = Up.Rotate(matrix);
            var right = Right.Rotate(matrix);
            AddRow(joint, first, second, up);
            AddRow(joint, first, second, right);
            AddRow(joint, first + front * PinLength, second + Axis * PinLength, up);
            AddRow(joint, first + front * PinLength, second + Axis * PinLength, right);
            AddRow(joint, first + up * PinLength, second + Up * PinLength, right);
        };
    }

    private static bool HasContact(IntPtr body, IntPtr other)
    {
        if (other == IntPtr.Zero) return false;
        for (var joint = NewtonBodyGetFirstContactJoint(body); joint != IntPtr.Zero; joint = NewtonBodyGetNextContactJoint(body, joint))
        {
            if (IsPair(joint, body, other) && NewtonContactJointGetContactCount(joint) > 0) return true;
        }
        return false;
    }

    private static object Snapshot(IntPtr body)
    {
        Vector position, velocity, omega;
        NewtonBodyGetPosition(body, out position);
        NewtonBodyGetVelocity(body, out velocity);
        NewtonBodyGetOmega(body, out omega);
        return new { position = position.Values(), velocity = velocity.Values(), omega = omega.Values() };
    }

    private static object Run(string name, int seconds, float advanceZ = 0, float ballRadius = 0, float ballMass = 0,
        bool bound = false, bool side = false, bool driveWithoutContact = false, bool releaseDownward = false)
    {
        Console.Error.WriteLine("Newton slider case " + name);
        var world = NewtonCreate();
        try
        {
            NewtonSetThreadsCount(world, 1);
            var defaultGroup = NewtonMaterialGetDefaultGroupID(world);
            NewtonMaterialSetDefaultSoftness(world, defaultGroup, defaultGroup, .05f);
            NewtonMaterialSetDefaultElasticity(world, defaultGroup, defaultGroup, .4f);
            NewtonMaterialSetDefaultFriction(world, defaultGroup, defaultGroup, 1, .5f);
            // The scene allocates WOOD, FINISH and LEVEL before BALL and ELEVATOR.
            for (int i = 0; i < 3; i++) NewtonMaterialCreateGroupID(world);
            var ballGroup = NewtonMaterialCreateGroupID(world);
            var floorGroup = NewtonMaterialCreateGroupID(world);
            var start = Floor + new Vector(0, advanceZ * (2f / 3), advanceZ);
            var platform = Body(world, Box(world, FloorSize), start, FloorSize, floorGroup, .5f);
            NewtonBodySetForceAndTorqueCallback(platform, NoGravity);
            var foot = Body(world, Box(world, FootSize), Foot, FootSize, floorGroup, 0);
            var sliderRows = SliderRows(platform);
            if (NewtonConstraintCreateUserJoint(world, 5, sliderRows, IntPtr.Zero, platform, IntPtr.Zero) == IntPtr.Zero)
                throw new InvalidOperationException("Newton did not create the five-row joint.");
            var ball = IntPtr.Zero;
            ForceProcess ballGravity = (body, dt, thread) =>
            {
                var force = new Vector(0, -ballMass * Gravity, 0);
                NewtonBodyAddForce(body, ref force);
            };
            var drop = side ? new Vector(0, 0, -5 - ballRadius - .2f) : new Vector(0, .25f + ballRadius + .035f, 0);
            if (ballRadius > 0)
            {
                var ballSize = new Vector(ballRadius, ballRadius, ballRadius);
                ball = Body(world, NewtonCreateSphere(world, ballRadius, 0, IntPtr.Zero), start + drop, ballSize, ballGroup, ballMass);
                NewtonBodySetForceAndTorqueCallback(ball, ballGravity);
                if (side)
                {
                    var incoming = new Vector(0, 0, 3);
                    NewtonBodySetVelocity(ball, ref incoming);
                }
            }

            bool contactRequest = false;
            int contactCallbacks = 0;
            ContactProcess processContact = (joint, dt, thread) =>
            {
                if (ball != IntPtr.Zero && IsPair(joint, platform, ball))
                {
                    contactRequest = true;
                    contactCallbacks++;
                }
            };
            if (bound)
            {
                NewtonMaterialSetDefaultElasticity(world, floorGroup, ballGroup, .3f);
                NewtonMaterialSetDefaultFriction(world, floorGroup, ballGroup, .8f, .99f);
                NewtonMaterialSetCollisionCallback(world, floorGroup, ballGroup, IntPtr.Zero, processContact);
            }

            if (releaseDownward)
            {
                var downward = new Vector(0, -2, -3);
                NewtonBodySetVelocity(platform, ref downward);
            }
            float damping = NewtonBodyGetLinearDamping(platform);
            var samples = new List<object>();
            var direction = 1;
            int? firstBallContact = null, firstFootContact = null, gateTick = null, firstDrive = null, lastDrive = null;
            float minY = start.Y, maxZ = start.Z;
            for (int tick = 0; tick <= seconds * PhysicsHz; tick++)
            {
                Vector platformPosition;
                NewtonBodyGetPosition(platform, out platformPosition);
                minY = Math.Min(minY, platformPosition.Y);
                maxZ = Math.Max(maxZ, platformPosition.Z);
                bool newBallContact = !firstBallContact.HasValue && HasContact(platform, ball);
                bool newFootContact = !firstFootContact.HasValue && HasContact(platform, foot);
                if (newBallContact) firstBallContact = tick;
                if (newFootContact) firstFootContact = tick;
                if (platformPosition.Y > 14 && direction == 1) direction = -1;
                else if (platformPosition.Y < -10 && direction == -1) direction = 1;
                bool reachedGate = false;
                if (tick % (PhysicsHz / ControlHz) == 0 && (contactRequest || driveWithoutContact))
                {
                    if (!gateTick.HasValue && platformPosition.Z < 40)
                    {
                        var request = new Vector(0, 0, 3 * direction);
                        NewtonBodySetVelocity(platform, ref request);
                        firstDrive = firstDrive ?? tick;
                        lastDrive = tick;
                    }
                    else if (!gateTick.HasValue)
                    {
                        gateTick = tick;
                        reachedGate = true;
                    }
                    contactRequest = false;
                }

                if (tick % (PhysicsHz / 2) == 0 || newBallContact || newFootContact || reachedGate || firstDrive == tick)
                    samples.Add(new { tick, platform = Snapshot(platform), ball = ball == IntPtr.Zero ? null : Snapshot(ball) });
                if (tick < seconds * PhysicsHz) NewtonUpdate(world, 1f / PhysicsHz);
            }

            GC.KeepAlive(processContact);
            GC.KeepAlive(sliderRows);
            GC.KeepAlive(ballGravity);
            return new { name, bound, radius = ballRadius, mass = ballMass, start = start.Values(),
                initialBall = ball == IntPtr.Zero ? null : (start + drop).Values(), damping, firstBallContact, firstFootContact,
                firstDrive, lastDrive, gateTick, contactCallbacks, minY, maxZ, samples };
        }
        finally { NewtonDestroy(world); }
    }

    private static void Main()
    {
        var result = new {
            version = NewtonWorldGetVersion(), physicsHz = PhysicsHz, controlHz = ControlHz,
            cases = new[] {
                Run("empty", 2),
                Run("snapshot-top", 2, ballRadius: .1f, ballMass: 5),
                Run("snapshot-side", 2, ballRadius: .1f, ballMass: 5, side: true),
                Run("linked-ride", 20, ballRadius: .02f, ballMass: 1, bound: true),
                Run("linked-gate", 4, advanceZ: 30.6f, ballRadius: .02f, ballMass: 1, bound: true),
                Run("unloaded-gate", 21, driveWithoutContact: true),
                Run("lower-foot", 3, advanceZ: .25f, releaseDownward: true),
            },
        };
        var serializer = new JavaScriptSerializer { MaxJsonLength = 8 * 1024 * 1024 };
        Console.WriteLine(serializer.Serialize(result));
    }
}
