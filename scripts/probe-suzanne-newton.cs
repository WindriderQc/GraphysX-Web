using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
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
    private static Vector courseTorque;
    private static readonly ForceCallback ApplyCourseControls = (body, delta, thread) =>
    {
        ApplyGravity(body, delta, thread);
        NewtonBodyAddTorque(body, ref courseTorque);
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
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodySetOmega(IntPtr body, ref Vector omega);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodyGetOmega(IntPtr body, out Vector omega);
    [DllImport(Library, CallingConvention = Convention)] private static extern float NewtonBodyGetLinearDamping(IntPtr body);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodyGetAngularDamping(IntPtr body, out Vector damping);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodySetForceAndTorqueCallback(IntPtr body, ForceCallback callback);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodyAddForce(IntPtr body, ref Vector force);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodyAddTorque(IntPtr body, ref Vector torque);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonBodyGetFirstContactJoint(IntPtr body);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonBodyGetNextContactJoint(IntPtr body, IntPtr joint);
    [DllImport(Library, CallingConvention = Convention)] private static extern int NewtonContactJointGetContactCount(IntPtr joint);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonContactJointGetFirstContact(IntPtr joint);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonContactJointGetNextContact(IntPtr joint, IntPtr contact);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonContactGetMaterial(IntPtr contact);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonMaterialGetContactPositionAndNormal(IntPtr material, IntPtr body, out Vector position, out Vector normal);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonJointGetBody0(IntPtr joint);
    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonJointGetBody1(IntPtr joint);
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

    private static IntPtr CreateArduinoCourse(IntPtr world, string[] rows, bool floor, Vector spawn, out int blocks, bool nativeOrder = false)
    {
        // SceneEditor::BuildASCIIScene puts the cubes at half-cell centres.
        // The trial keeps their native sizes and the square addFloor(size.x) below them.
        int width = rows[0].Length;
        NewtonSetThreadsCount(world, 1);
        if (nativeOrder)
        {
            // PhysmatCache::createNewtonDefaultMaterial changes the default/default pair.
            int material = NewtonMaterialGetDefaultGroupID(world);
            NewtonMaterialSetDefaultSoftness(world, material, material, .05f);
            NewtonMaterialSetDefaultElasticity(world, material, material, .4f);
            NewtonMaterialSetDefaultFriction(world, material, material, 1, .5f);
        }
        int ground = NewtonMaterialCreateGroupID(world);
        int walls = NewtonMaterialCreateGroupID(world);
        int ballGroup = NewtonMaterialCreateGroupID(world);
        blocks = 0;
        if (floor && !nativeOrder)
            Body(world, NewtonCreateBox(world, width, 2, width, 0, IntPtr.Zero), ground,
                new Vector(width / 2f, -1, width / 2f));
        for (int row = 0; row < rows.Length; row++)
        {
            if (rows[row].Length != width) throw new InvalidDataException("Ragged ASCII course.");
            for (int column = 0; column < width; column++)
            {
                char symbol = rows[row][column];
                if ("#M$rTZz".IndexOf(symbol) < 0) continue;
                int group = "M$r".IndexOf(symbol) >= 0 ? ground : walls;
                Body(world, NewtonCreateBox(world, 1, 1, 1, 0, IntPtr.Zero), group,
                    new Vector(column + .5f, .5f, row + .5f));
                blocks++;
            }
        }
        if (nativeOrder)
        {
            // BallZScreen builds the cells, adds the floor, then its 90-degree runway.
            if (floor) Body(world, NewtonCreateBox(world, width, 2, width, 0, IntPtr.Zero), ground,
                new Vector(width / 2f, -1, width / 2f));
            Body(world, NewtonCreateBox(world, 4, .1f, 24, 0, IntPtr.Zero), NewtonMaterialGetDefaultGroupID(world),
                new Vector(30, 0, 15));
        }
        var ball = Body(world, NewtonCreateSphere(world, Radius, 0, IntPtr.Zero), ballGroup, spawn);
        NewtonBodySetMassMatrix(ball, 1, Inertia, Inertia, Inertia);
        NewtonBodySetForceAndTorqueCallback(ball, ApplyCourseControls);
        return ball;
    }

    private static void SetCourseControls(ref float throttle, double radians, bool held)
    {
        throttle = Math.Max(0, Math.Min(.5f, throttle + (held ? .05f : -.05f)));
        courseTorque = new Vector(-(float)Math.Cos(radians) * throttle, 0, -(float)Math.Sin(radians) * throttle);
    }

    private static void DriveArduinoCourse(string ascii, Vector spawn, Vector velocity, bool withCans = false, bool detailed = false, int delay = 0)
    {
        var rows = File.ReadAllLines(ascii);
        var world = NewtonCreate();
        var json = new JavaScriptSerializer();
        try
        {
            int blocks;
            var ball = CreateArduinoCourse(world, rows, true, spawn, out blocks, withCans);
            var cans = new IntPtr[0];
            if (withCans)
            {
                int group = NewtonMaterialGetDefaultGroupID(world);
                cans = Array.ConvertAll(CokeStack(), point => CreateCan(world, group, point));
            }
            NewtonBodySetVelocity(ball, ref velocity);
            // Diagnostic counterpart to the Web's delayed rules reset. The
            // cans continue falling while only the ball returns to spawn.
            if (delay > 0)
            {
                courseTorque = new Vector();
                for (int i = 0; i < delay; i++) NewtonUpdate(world, Tick);
                var pose = new float[16];
                NewtonBodyGetMatrix(ball, pose);
                pose[12] = spawn.X;
                pose[13] = spawn.Y;
                pose[14] = spawn.Z;
                NewtonBodySetMatrix(ball, pose);
                var zero = new Vector();
                NewtonBodySetVelocity(ball, ref zero);
                NewtonBodySetOmega(ball, ref zero);
            }
            Console.WriteLine(json.Serialize(new { width = rows[0].Length, rows = rows.Length, blocks, version = NewtonWorldGetVersion() }));
            float throttle = 0;
            int tick = 0;
            string command;
            while ((command = Console.ReadLine()) != null)
            {
                var input = command.Split(' ');
                if (input.Length != 2 || (input[1] != "0" && input[1] != "1"))
                    throw new ArgumentException("Each course input is <heading degrees> <button held 0|1>.");
                double radians = double.Parse(input[0], CultureInfo.InvariantCulture) * Math.PI / 180;
                SetCourseControls(ref throttle, radians, input[1] == "1");
                NewtonUpdate(world, Tick);
                Vector p, v;
                NewtonBodyGetPosition(ball, out p);
                NewtonBodyGetVelocity(ball, out v);
                var normals = new List<float[]>();
                var touchingCans = new List<int>();
                for (var joint = NewtonBodyGetFirstContactJoint(ball); joint != IntPtr.Zero; joint = NewtonBodyGetNextContactJoint(ball, joint))
                {
                    if (NewtonJointIsActive(joint) == 0) continue;
                    if (withCans && NewtonContactJointGetContactCount(joint) > 0)
                    {
                        var a = NewtonJointGetBody0(joint);
                        int index = Array.IndexOf(cans, a == ball ? NewtonJointGetBody1(joint) : a);
                        if (index >= 0) touchingCans.Add(index);
                    }
                    for (var contact = NewtonContactJointGetFirstContact(joint); contact != IntPtr.Zero; contact = NewtonContactJointGetNextContact(joint, contact))
                    {
                        Vector point, normal;
                        NewtonMaterialGetContactPositionAndNormal(NewtonContactGetMaterial(contact), ball, out point, out normal);
                        normals.Add(normal.Array());
                    }
                }
                touchingCans.Sort();
                if (detailed)
                    Console.WriteLine(json.Serialize(new { tick = ++tick, position = p.Array(), velocity = v.Array(), normals, touchingCans, throttle,
                        ball = DetailedBody(ball), cans = Array.ConvertAll(cans, DetailedBody), pairs = DetailedPairs(ball, cans, false) }));
                else if (withCans) Console.WriteLine(json.Serialize(new { position = p.Array(), velocity = v.Array(), normals, touchingCans }));
                else Console.WriteLine(json.Serialize(new { position = p.Array(), velocity = v.Array(), normals }));
            }
        }
        finally { NewtonDestroy(world); }
    }

    private static Vector ParseVector(string[] args, int start)
    {
        return new Vector(float.Parse(args[start], CultureInfo.InvariantCulture),
            float.Parse(args[start + 1], CultureInfo.InvariantCulture),
            float.Parse(args[start + 2], CultureInfo.InvariantCulture));
    }

    private static object ArduinoCourse(string ascii, bool floor, bool centerSpawn)
    {
        var rows = File.ReadAllLines(ascii);
        var width = rows[0].Length;
        var world = NewtonCreate();
        try
        {
            var spawn = centerSpawn ? new Vector(5.5f, 2, 5.5f) : new Vector(5, 2, 5);
            int blocks;
            var ball = CreateArduinoCourse(world, rows, floor, spawn, out blocks);

            // Fixed world directions stand in for successive valid TV3D floor
            // picks. Both ports ramp the archived throttle at 60 updates/s.
            var phases = new[] {
                new { ticks = 60, heading = 90, held = false },
                new { ticks = 90, heading = 90, held = true },
                new { ticks = 90, heading = 180, held = true },
                new { ticks = 90, heading = 180, held = false },
                new { ticks = 60, heading = 270, held = true }
            };
            int step = 0;
            float throttle = 0, maxSpin = 0;
            var samples = new List<object>();
            foreach (var phase in phases)
            {
                double radians = phase.heading * Math.PI / 180;
                for (int i = 0; i < phase.ticks; i++)
                {
                    SetCourseControls(ref throttle, radians, phase.held);
                    NewtonUpdate(world, Tick);
                    step++;
                    Vector p, v, omega;
                    NewtonBodyGetPosition(ball, out p);
                    NewtonBodyGetVelocity(ball, out v);
                    NewtonBodyGetOmega(ball, out omega);
                    maxSpin = Math.Max(maxSpin, (float)Math.Sqrt(omega.X * omega.X + omega.Y * omega.Y + omega.Z * omega.Z));
                    if (step % 15 == 0)
                        samples.Add(new { step, position = p.Array(), velocity = v.Array(), omega = omega.Array() });
                }
            }
            return new { course = Path.GetFileName(ascii), width, rows = rows.Length, blocks, floor, spawn = spawn.Array(), phases, maxSpin, samples };
        }
        finally { NewtonDestroy(world); }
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

    // A possible initial Human::setRandomDirection (+Z), before the first random turn.
    private const float HumanMass = .2f;
    private static readonly ForceCallback ApplyHuman = (body, delta, thread) =>
    {
        var force = new Vector(0, -Gravity * HumanMass, .2f);
        NewtonBodyAddForce(body, ref force);
    };

    private static object ReadBody(IntPtr body)
    {
        Vector p, v, omega;
        NewtonBodyGetPosition(body, out p);
        NewtonBodyGetVelocity(body, out v);
        NewtonBodyGetOmega(body, out omega);
        return new { position = p.Array(), velocity = v.Array(), omega = omega.Array() };
    }

    private static object ArduinoHuman(float offset, bool rolling = false)
    {
        var world = NewtonCreate();
        try
        {
            NewtonSetThreadsCount(world, 1);
            // The Level 2 lane between the Z columns at x=5 and x=9.
            float y = rolling ? Radius : 2.5f;
            if (rolling)
                Body(world, NewtonCreateBox(world, 20, 2, 20, 0, IntPtr.Zero),
                    NewtonMaterialCreateGroupID(world), new Vector(10, -1, 10));
            var ball = Body(world, NewtonCreateSphere(world, Radius, 0, IntPtr.Zero),
                NewtonMaterialCreateGroupID(world), new Vector(7, y, 5));
            var human = Body(world, NewtonCreateSphere(world, Radius, 0, IntPtr.Zero),
                NewtonMaterialCreateGroupID(world), new Vector(8, y, 5 + offset));
            var velocity = new Vector(6, 0, 0);
            NewtonBodySetVelocity(ball, ref velocity);
            NewtonBodySetMassMatrix(ball, 1, Inertia, Inertia, Inertia);
            if (rolling)
            {
                var omega = new Vector(0, 0, -velocity.X / Radius);
                NewtonBodySetOmega(ball, ref omega);
            }
            float inertia = .7f * HumanMass * (Radius * Radius + Radius * Radius) / 12f;
            NewtonBodySetMassMatrix(human, HumanMass, inertia, inertia, inertia);
            NewtonBodySetForceAndTorqueCallback(ball, ApplyGravity);
            NewtonBodySetForceAndTorqueCallback(human, ApplyHuman);
            int first = 0;
            object recovery = null;
            object impact = null;
            for (int tick = 1; tick <= (rolling ? 20 : 12); tick++)
            {
                NewtonUpdate(world, Tick);
                if (first == 0 && ActiveContact(ball, human)) first = tick;
                if (tick == 12) impact = new { ball = ReadBody(ball), human = ReadBody(human) };
                if (tick == 20) recovery = new { ball = ReadBody(ball), human = ReadBody(human) };
            }
            return new { offset, rolling, first, impact, recovery };
        }
        finally { NewtonDestroy(world); }
    }


    private static object ArduinoCrowd(string layout, bool rolling)
    {
        var world = NewtonCreate();
        try
        {
            NewtonSetThreadsCount(world, 1);
            float y = rolling ? Radius : 2.5f;
            if (rolling)
                Body(world, NewtonCreateBox(world, 20, 2, 20, 0, IntPtr.Zero),
                    NewtonMaterialCreateGroupID(world), new Vector(10, -1, 10));
            var ball = Body(world, NewtonCreateSphere(world, Radius, 0, IntPtr.Zero),
                NewtonMaterialCreateGroupID(world), new Vector(7, y, 5));
            Vector[] starts;
            switch (layout)
            {
                case "pair":
                    starts = new[] { new Vector(8, y, 4.68f), new Vector(8, y, 5.32f) };
                    break;
                case "chain":
                    starts = new[] { new Vector(8, y, 5), new Vector(8.64f, y, 5) };
                    break;
                case "glance":
                    starts = new[] { new Vector(8, y, 5.31f), new Vector(8.5f, y, 5.74f) };
                    break;
                default:
                    throw new ArgumentException("Unknown crowd layout.", "layout");
            }
            var humans = new IntPtr[starts.Length];
            var velocity = new Vector(6, 0, 0);
            NewtonBodySetVelocity(ball, ref velocity);
            NewtonBodySetMassMatrix(ball, 1, Inertia, Inertia, Inertia);
            if (rolling)
            {
                var omega = new Vector(0, 0, -velocity.X / Radius);
                NewtonBodySetOmega(ball, ref omega);
            }
            NewtonBodySetForceAndTorqueCallback(ball, ApplyGravity);
            float inertia = .7f * HumanMass * (Radius * Radius + Radius * Radius) / 12f;
            for (int i = 0; i < humans.Length; i++)
            {
                humans[i] = Body(world, NewtonCreateSphere(world, Radius, 0, IntPtr.Zero),
                    NewtonMaterialCreateGroupID(world), starts[i]);
                NewtonBodySetMassMatrix(humans[i], HumanMass, inertia, inertia, inertia);
                NewtonBodySetForceAndTorqueCallback(humans[i], ApplyHuman);
            }
            int[] first = new int[humans.Length];
            int chainContact = 0;
            var samples = new List<object>();
            for (int tick = 1; tick <= 20; tick++)
            {
                NewtonUpdate(world, Tick);
                for (int i = 0; i < humans.Length; i++)
                {
                    if (first[i] == 0 && ActiveContact(ball, humans[i])) first[i] = tick;
                }
                if (chainContact == 0 && ActiveContact(humans[0], humans[1])) chainContact = tick;
                if (tick == 6 || tick == 8 || tick == 12 || tick == 16 || tick == 20)
                    samples.Add(new { tick, ball = ReadBody(ball), humans = Array.ConvertAll(humans, ReadBody) });
            }
            return new { layout, rolling, starts = Array.ConvertAll(starts, s => s.Array()), first, chainContact, samples };
        }
        finally { NewtonDestroy(world); }
    }

    private static bool ActiveContact(IntPtr a, IntPtr b)
    {
        for (var joint = NewtonBodyGetFirstContactJoint(a); joint != IntPtr.Zero; joint = NewtonBodyGetNextContactJoint(a, joint))
            if ((NewtonJointGetBody0(joint) == b || NewtonJointGetBody1(joint) == b)
                && NewtonJointIsActive(joint) != 0 && NewtonContactJointGetContactCount(joint) > 0) return true;
        return false;
    }

    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodyGetMatrix(IntPtr body, [Out] float[] matrix);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodySetMatrix(IntPtr body, float[] matrix);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodySetForce(IntPtr body, ref Vector force);

    private static object ArduinoReset()
    {
        var world = NewtonCreate();
        try
        {
            NewtonSetThreadsCount(world, 1);
            var start = new Vector(21, .3f, 6);
            var velocity = new Vector(2, 0, 0);
            var omega = new Vector(0, 0, -velocity.X / Radius);
            var ball = Body(world, NewtonCreateSphere(world, Radius, 0, IntPtr.Zero),
                NewtonMaterialCreateGroupID(world), start);
            NewtonBodySetMassMatrix(ball, 1, Inertia, Inertia, Inertia);
            NewtonBodySetForceAndTorqueCallback(ball, ApplyGravity);
            NewtonBodySetVelocity(ball, ref velocity);
            NewtonBodySetOmega(ball, ref omega);
            int belowY = 0, belowMinimum = 0;
            var fall = new List<float[]>();
            var samples = new List<object>();
            for (int tick = 1; tick <= 600; tick++)
            {
                NewtonUpdate(world, Tick);
                Vector position;
                NewtonBodyGetPosition(ball, out position);
                fall.Add(position.Array());
                if (belowY == 0 && position.Y < -5) belowY = tick;
                if (belowMinimum == 0 && position.Y < -7) belowMinimum = tick;
                if (tick == 60 || tick == 90 || tick == 120 || tick == 180 || tick == 360 || tick == 600)
                    samples.Add(new { tick, body = ReadBody(ball) });
            }
            object before = ReadBody(ball);
            float[] transform = new float[16];
            NewtonBodyGetMatrix(ball, transform);
            transform[12] = 5; transform[13] = 2; transform[14] = 5;
            NewtonBodySetMatrix(ball, transform);
            var zero = new Vector(0, 0, 0);
            NewtonBodySetForce(ball, ref zero);
            NewtonBodySetVelocity(ball, ref zero);
            object after = ReadBody(ball);
            return new { start = start.Array(), velocity = velocity.Array(), omega = omega.Array(), belowY, belowMinimum, fall, samples, before, after };
        }
        finally { NewtonDestroy(world); }
    }

    [DllImport(Library, CallingConvention = Convention)] private static extern IntPtr NewtonCreateCylinder(IntPtr world, float r0, float r1, float height, int id, IntPtr offset);
    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonBodyGetMass(IntPtr body, out float mass, out float x, out float y, out float z);

    private const float CanMass = .01f;
    private static readonly ForceCallback ApplyCan = (body, delta, thread) =>
    {
        var force = new Vector(0, -Gravity * CanMass, 0);
        NewtonBodyAddForce(body, ref force);
    };

    private static IntPtr CreateCan(IntPtr world, int group, Vector p)
    {
        // PhysGeom::matrix_TVMeshToNewton rolls the X-aligned cylinder onto Y.
        var shape = NewtonCreateCylinder(world, .2f, .2f, .5f, 0, IntPtr.Zero);
        float angle = (float)(Math.PI * .5);
        float c = (float)Math.Cos(angle), s = (float)Math.Sin(angle);
        var matrix = new float[] { c, s, 0, 0, -s, c, 0, 0, 0, 0, 1, 0, p.X, p.Y, p.Z, 1 };
        var body = NewtonCreateDynamicBody(world, shape, matrix);
        NewtonDestroyCollision(shape);
        NewtonBodySetMaterialGroupID(body, group);
        float xx = .7f * CanMass * (.5f * .5f + .2f * .2f) / 12;
        float yy = .7f * CanMass * (.2f * .2f + .2f * .2f) / 12;
        NewtonBodySetMassMatrix(body, CanMass, xx, yy, xx);
        NewtonBodySetForceAndTorqueCallback(body, ApplyCan);
        return body;
    }

    [DllImport(Library, CallingConvention = Convention)] private static extern int NewtonBodyGetSleepState(IntPtr body);

    private static bool TouchesBlock(IntPtr body)
    {
        for (var joint = NewtonBodyGetFirstContactJoint(body); joint != IntPtr.Zero; joint = NewtonBodyGetNextContactJoint(body, joint))
        {
            if (NewtonJointIsActive(joint) == 0 || NewtonContactJointGetContactCount(joint) == 0) continue;
            var a = NewtonJointGetBody0(joint);
            var other = a == body ? NewtonJointGetBody1(joint) : a;
            float mass, x, y, z;
            NewtonBodyGetMass(other, out mass, out x, out y, out z);
            Vector p;
            NewtonBodyGetPosition(other, out p);
            if (mass == 0 && p.Y > 0) return true;
        }
        return false;
    }

    private static object ObserveResponse(IntPtr world, IntPtr[] bodies, bool cans)
    {
        var frames = new List<object>();
        var block = new int[bodies.Length];
        var sleep = new int[bodies.Length];
        var exit = new int[bodies.Length];
        int end = cans ? 3600 : 20;
        for (int tick = 1; tick <= end; tick++)
        {
            NewtonUpdate(world, Tick);
            for (int i = 0; i < bodies.Length; i++)
            {
                if (block[i] == 0 && TouchesBlock(bodies[i])) block[i] = tick;
                if (!cans) continue;
                Vector p;
                NewtonBodyGetPosition(bodies[i], out p);
                if (exit[i] == 0 && p.Y < -2) exit[i] = tick;
                if (NewtonBodyGetSleepState(bodies[i]) == 0) sleep[i] = 0;
                else if (sleep[i] == 0) sleep[i] = tick;
            }
            if (cans ? (tick == 1 || tick == 12 || tick == 20 || tick == 30 || tick == 45 || tick == 60 ||
                tick == 90 || tick == 120 || tick == 180 || tick == 300 || tick == 600 || tick == 1200 || tick == end)
                : tick >= 12)
                frames.Add(new { tick, states = Array.ConvertAll(bodies, ReadBody) });
        }
        return new { block, sleep, exit, frames };
    }

    private static void ArduinoResponse(string stockRoom, int version)
    {
        var two = File.ReadAllLines(Path.Combine(stockRoom, "Level2_base.ASCII"));
        var three = File.ReadAllLines(Path.Combine(stockRoom, "Level3_base.ASCII"));
        var cases = new List<object>();
        var rest = new Vector();
        var east = new Vector(6, 0, 0);
        var stack = CokeStack();
        foreach (int speed in new[] { 5, 6, 7 })
        {
            var pair = new[] { new Vector(8, .3f, 4.65f), new Vector(8, .3f, 5.35f) };
            cases.Add(ImpactTrace(two, "wall-" + speed, false, new Vector(7, .3f, 5),
                new Vector(speed, 0, 0), new Vector(0, 0, -speed / .3f), pair, null, true, true));
        }
        cases.Add(ImpactTrace(three, "drop", true, new Vector(5, 2, 5), rest, rest, stack, null, true, true));
        cases.Add(ImpactTrace(three, "stack", true, new Vector(4, 3.5f, 7.5f), east, rest, stack, null, true, true));
        cases.Add(ImpactTrace(three, "stack-low", true, new Vector(4, 1.3f, 7.5f), east, new Vector(0, 0, -20), stack, null, true, true));
        Console.WriteLine(new JavaScriptSerializer().Serialize(new { version, dt = Tick, cases }));
    }

    private static object ImpactTrial(string[] rows, string name, bool cans, Vector start,
        Vector velocity, Vector spin, params Vector[] targets)
    {
        return ImpactTrace(rows, name, cans, start, velocity, spin, targets, new[] { 12, 20 });
    }

    private static object ImpactTrace(string[] rows, string name, bool cans, Vector start,
        Vector velocity, Vector spin, Vector[] targets, int[] sampleTicks, bool nativeOrder = false, bool response = false, bool pose = false)
    {
        var world = NewtonCreate();
        try
        {
            int blocks;
            courseTorque = new Vector();
            var ball = CreateArduinoCourse(world, rows, true, start, out blocks, nativeOrder);
            NewtonBodySetVelocity(ball, ref velocity);
            NewtonBodySetOmega(ball, ref spin);
            int group = nativeOrder && cans ? NewtonMaterialGetDefaultGroupID(world) : NewtonMaterialCreateGroupID(world);
            var bodies = new IntPtr[targets.Length];
            var initial = new List<float[]>();
            for (int i = 0; i < targets.Length; i++)
            {
                initial.Add(targets[i].Array());
                if (cans) bodies[i] = CreateCan(world, group, targets[i]);
                else
                {
                    var actor = Body(world, NewtonCreateSphere(world, Radius, 0, IntPtr.Zero), group, targets[i]);
                    float moment = .7f * HumanMass * (Radius * Radius + Radius * Radius) / 12;
                    NewtonBodySetMassMatrix(actor, HumanMass, moment, moment, moment);
                    NewtonBodySetForceAndTorqueCallback(actor, ApplyHuman);
                    bodies[i] = actor;
                }
            }
            if (response)
                return new { name, level = cans ? 3 : 2, blocks, start = start.Array(), velocity = velocity.Array(),
                    spin = spin.Array(), initial, response = ObserveResponse(world, bodies, cans) };
            float mass, xx, yy, zz;
            NewtonBodyGetMass(bodies[0], out mass, out xx, out yy, out zz);
            var contacts = new List<object>();
            var samples = new List<object>();
            for (int tick = 1; tick <= sampleTicks[sampleTicks.Length - 1]; tick++)
            {
                NewtonUpdate(world, Tick);
                var touching = new List<int>();
                for (var joint = NewtonBodyGetFirstContactJoint(ball); joint != IntPtr.Zero;
                    joint = NewtonBodyGetNextContactJoint(ball, joint))
                {
                    if (NewtonJointIsActive(joint) == 0 || NewtonContactJointGetContactCount(joint) == 0) continue;
                    var a = NewtonJointGetBody0(joint);
                    int index = Array.IndexOf(bodies, a == ball ? NewtonJointGetBody1(joint) : a);
                    if (index >= 0) touching.Add(index);
                }
                if (touching.Count > 0)
                {
                    touching.Sort();
                    contacts.Add(new { tick, touching });
                }
                if (Array.IndexOf(sampleTicks, tick) >= 0)
                    samples.Add(new { tick, ball = ReadBody(ball), targets = pose ? Array.ConvertAll(bodies, DetailedBody) : Array.ConvertAll(bodies, ReadBody) });
            }
            return new { name, level = cans ? 3 : 2, blocks, mass, inertia = new[] { xx, yy, zz }, start = start.Array(),
                velocity = velocity.Array(), spin = spin.Array(), initial, contacts, samples };
        }
        finally { NewtonDestroy(world); }
    }

    private static Vector[] CokeStack()
    {
        var stack = new Vector[10];
        for (int i = 0; i < stack.Length; i++) stack[i] = new Vector(5, .5f + i, 7.5f);
        return stack;
    }

    private static void ArduinoCanSpin(string stockRoom, int version)
    {
        var rows = File.ReadAllLines(Path.Combine(stockRoom, "Level3_base.ASCII"));
        var rest = new Vector();
        var sampleTicks = new[] { 1, 2, 3, 4, 5, 6, 12, 20, 30 };
        var point = new[] { new Vector(5, 3.5f, 7.5f) };
        var cases = new[] {
            ImpactTrace(rows, "fast-high-x", true, new Vector(4, 3.72f, 7.5f), new Vector(18, 0, 0), rest, point, sampleTicks, true, pose: true),
            ImpactTrace(rows, "fast-high-z", true, new Vector(5, 3.72f, 6.5f), new Vector(0, 0, 18), rest, point, sampleTicks, true, pose: true),
            ImpactTrace(rows, "fast-rim-x", true, new Vector(4, 3.84f, 7.5f), new Vector(20, 0, 0), rest, point, sampleTicks, true, pose: true),
            ImpactTrace(rows, "fast-rim-z", true, new Vector(5, 3.84f, 6.5f), new Vector(0, 0, 20), rest, point, sampleTicks, true, pose: true),
            ImpactTrace(rows, "hard-rim-z", true, new Vector(5, 3.83f, 6.5f), new Vector(0, 0, 35), rest, point, sampleTicks, true, pose: true),
            ImpactTrace(rows, "fast-stack-z", true, new Vector(5, 3.72f, 6.5f), new Vector(0, 0, 18), rest, CokeStack(), sampleTicks, true, pose: true),
        };
        var world = NewtonCreate();
        var free = new List<object>();
        try {
            NewtonSetThreadsCount(world, 1);
            var body = CreateCan(world, NewtonMaterialGetDefaultGroupID(world), new Vector(5, 20, 7.5f));
            var omega = new Vector(0, 0, 90);
            NewtonBodySetOmega(body, ref omega);
            for (int tick = 1; tick <= 6; tick++) {
                NewtonUpdate(world, Tick);
                free.Add(new { tick, body = DetailedBody(body) });
            }
        } finally { NewtonDestroy(world); }
        Console.WriteLine(new JavaScriptSerializer().Serialize(new { version, dt = Tick, cases, free }));
    }

    [DllImport(Library, CallingConvention = Convention)] private static extern float NewtonMaterialGetContactTangentSpeed(IntPtr material, int index);

    // Inspect single-can contacts on the actual Level 3 board, including both
    // cells at the authored seam. Keep the real manifold in the sample frames.
    private static object PlatformWitness(string[] rows, string name, Vector start, Vector velocity,
        Vector spin, Vector canPoint, int[] sampleTicks)
    {
        var world = NewtonCreate();
        try
        {
            int blocks;
            courseTorque = new Vector();
            var ball = CreateArduinoCourse(world, rows, true, start, out blocks, true);
            NewtonBodySetVelocity(ball, ref velocity);
            NewtonBodySetOmega(ball, ref spin);
            var can = CreateCan(world, NewtonMaterialGetDefaultGroupID(world), canPoint);
            var samples = new List<object>();
            int firstSupport = 0, firstBall = 0, sleep = 0;
            for (int tick = 1; tick <= sampleTicks[sampleTicks.Length - 1]; tick++)
            {
                NewtonUpdate(world, Tick);
                bool retain = Array.IndexOf(sampleTicks, tick) >= 0;
                var contacts = new List<object>();
                bool sleeping = NewtonBodyGetSleepState(can) != 0;
                if (!sleeping) sleep = 0;
                else if (sleep == 0) sleep = tick;
                for (var joint = NewtonBodyGetFirstContactJoint(can); joint != IntPtr.Zero; joint = NewtonBodyGetNextContactJoint(can, joint))
                {
                    if (NewtonJointIsActive(joint) == 0 || NewtonContactJointGetContactCount(joint) == 0) continue;
                    var a = NewtonJointGetBody0(joint);
                    var other = a == can ? NewtonJointGetBody1(joint) : a;
                    Vector center;
                    NewtonBodyGetPosition(other, out center);
                    string kind = other == ball ? "ball" : center.Y > 0 ? "platform" : "floor";
                    if (kind == "ball" && firstBall == 0) firstBall = tick;
                    if (kind == "platform" && firstSupport == 0) firstSupport = tick;
                    if (!retain) continue;
                    var points = new List<object>();
                    for (var contact = NewtonContactJointGetFirstContact(joint); contact != IntPtr.Zero; contact = NewtonContactJointGetNextContact(joint, contact))
                    {
                        var material = NewtonContactGetMaterial(contact);
                        Vector point, normal;
                        NewtonMaterialGetContactPositionAndNormal(material, can, out point, out normal);
                        points.Add(new { point = point.Array(), normal = normal.Array(),
                            slip = new[] { NewtonMaterialGetContactTangentSpeed(material, 0), NewtonMaterialGetContactTangentSpeed(material, 1) } });
                    }
                    contacts.Add(new { kind, center = center.Array(), points });
                }
                if (!retain) continue;
                var matrix = new float[16];
                NewtonBodyGetMatrix(can, matrix);
                samples.Add(new { tick, ball = ReadBody(ball), targets = new[] { ReadBody(can) },
                    axis = new[] { matrix[0], matrix[1], matrix[2] }, sleeping, contacts });
            }
            return new { name, level = 3, blocks, start = start.Array(), velocity = velocity.Array(), spin = spin.Array(),
                initial = new[] { canPoint.Array() }, firstSupport, firstBall, sleep, samples };
        }
        finally { NewtonDestroy(world); }
    }

    private static void ArduinoPlatformWitness(string stockRoom, int version)
    {
        var rows = File.ReadAllLines(Path.Combine(stockRoom, "Level3_base.ASCII"));
        var rest = new Vector();
        var drops = new[] { 1, 30, 31, 32, 33, 34, 45, 60, 70, 71, 79, 80, 90, 100, 120, 180 };
        var cases = new[] {
            PlatformWitness(rows, "seated-strike", new Vector(4, 1.3f, 7.5f), new Vector(6, 0, 0),
                new Vector(0, 0, -20), new Vector(5, 1.25f, 7.5f), new[] { 1, 6, 7, 8, 12, 20, 30, 40 }),
            PlatformWitness(rows, "drop-center", new Vector(5, 2, 5), rest, rest, new Vector(5.5f, 2.5f, 7.5f), drops),
            PlatformWitness(rows, "drop-seam", new Vector(5, 2, 5), rest, rest, new Vector(5, 2.5f, 7.5f), drops),
            PlatformWitness(rows, "drop-inner", new Vector(5, 2, 5), rest, rest, new Vector(5, .5f, 7.5f), drops),
            PlatformWitness(rows, "drop-edge", new Vector(5, 2, 5), rest, rest, new Vector(2.05f, 2.5f, 7.5f), drops),
            PlatformWitness(rows, "drop-overhang", new Vector(5, 2, 5), rest, rest, new Vector(1.9f, 2.5f, 7.5f), drops),
        };
        Console.WriteLine(new JavaScriptSerializer().Serialize(new { version, dt = Tick, cases }));
    }



    [DllImport(Library, CallingConvention = Convention)] private static extern void NewtonMaterialGetContactForce(IntPtr material, IntPtr body, out Vector force);
    [DllImport(Library, CallingConvention = Convention)] private static extern float NewtonMaterialGetContactPenetration(IntPtr material);
    [DllImport(Library, CallingConvention = Convention)] private static extern float NewtonMaterialGetContactNormalSpeed(IntPtr material);
    [DllImport(Library, CallingConvention = Convention)] private static extern float NewtonMaterialGetContactMaxNormalImpact(IntPtr material);
    [DllImport(Library, CallingConvention = Convention)] private static extern float NewtonMaterialGetContactMaxTangentImpact(IntPtr material, int index);

    private static object DetailedBody(IntPtr body)
    {
        Vector position, velocity, omega;
        NewtonBodyGetPosition(body, out position);
        NewtonBodyGetVelocity(body, out velocity);
        NewtonBodyGetOmega(body, out omega);
        var matrix = new float[16];
        NewtonBodyGetMatrix(body, matrix);
        return new { position = position.Array(), velocity = velocity.Array(), omega = omega.Array(), basis = new[] {
            matrix[0], matrix[1], matrix[2], matrix[4], matrix[5], matrix[6], matrix[8], matrix[9], matrix[10]
        }, sleeping = NewtonBodyGetSleepState(body) != 0 };
    }

    // Newton reports the final constraint force and the maximum impact over
    // four derivative evaluations. The latter detects a brief collision even
    // when the final force is already zero. It is not the integrated impulse.
    private static object DetailedPairs(IntPtr ball, IntPtr[] cans, bool keepPoints)
    {
        var pairs = new List<object>();
        for (int i = 0; i < cans.Length; i++)
        {
            var can = cans[i];
            for (var joint = NewtonBodyGetFirstContactJoint(can); joint != IntPtr.Zero; joint = NewtonBodyGetNextContactJoint(can, joint))
            {
                if (NewtonJointIsActive(joint) == 0 || NewtonContactJointGetContactCount(joint) == 0) continue;
                var a = NewtonJointGetBody0(joint);
                var other = a == can ? NewtonJointGetBody1(joint) : a;
                int peer = Array.IndexOf(cans, other);
                if (peer >= 0 && peer < i) continue;
                Vector center;
                NewtonBodyGetPosition(other, out center);
                string kind = other == ball ? "ball" : peer >= 0 ? "can" : center.Y > 0 ? "platform" : "floor";
                float normalImpact = 0, tangentImpact = 0, penetration = 0;
                var finalForce = new Vector();
                int count = 0;
                var points = new List<object>();
                for (var contact = NewtonContactJointGetFirstContact(joint); contact != IntPtr.Zero; contact = NewtonContactJointGetNextContact(joint, contact))
                {
                    var material = NewtonContactGetMaterial(contact);
                    Vector point, normal, force;
                    NewtonMaterialGetContactPositionAndNormal(material, can, out point, out normal);
                    NewtonMaterialGetContactForce(material, can, out force);
                    float depth = NewtonMaterialGetContactPenetration(material);
                    float peak = NewtonMaterialGetContactMaxNormalImpact(material);
                    float tangent0 = NewtonMaterialGetContactMaxTangentImpact(material, 0);
                    float tangent1 = NewtonMaterialGetContactMaxTangentImpact(material, 1);
                    normalImpact += Math.Abs(peak);
                    tangentImpact += (float)Math.Sqrt(tangent0 * tangent0 + tangent1 * tangent1);
                    penetration = Math.Max(penetration, depth);
                    finalForce.X += force.X;
                    finalForce.Y += force.Y;
                    finalForce.Z += force.Z;
                    count++;
                    if (keepPoints)
                        points.Add(new { point = point.Array(), normal = normal.Array(), force = force.Array(), depth, peak, tangent0, tangent1,
                            slip = new[] { NewtonMaterialGetContactTangentSpeed(material, 0), NewtonMaterialGetContactTangentSpeed(material, 1) },
                            approach = NewtonMaterialGetContactNormalSpeed(material) });
                }
                pairs.Add(new { can = i, kind, peer, center = center.Array(), count, normalImpact, tangentImpact,
                    penetration, finalForce = finalForce.Array(), points });
            }
        }
        return pairs;
    }

    // Controlled source-scale rolling inputs on the real Level 3 board.
    // The first two cases share the strike, but differ in support geometry.
    private static void CoupledTrials(string stockRoom, int version)
    {
        var rows = File.ReadAllLines(Path.Combine(stockRoom, "Level3_base.ASCII"));
        var cases = new List<object>();
        var names = new[] { "seated-strike", "center-strike", "slow-push", "fallen-side-push", "fallen-end-push", "fallen-glance" };
        foreach (var name in names)
        {
            bool fallen = name.StartsWith("fallen");
            bool slow = name == "slow-push";
            bool held = slow || fallen;
            float speed = held ? 1.5f : 6;
            float ballY = fallen ? .3f : 1.3f;
            float z = fallen ? 8.5f : 7.5f;
            float x = fallen ? 4.3f : name == "seated-strike" ? 5 : 5.5f;
            var point = new Vector(x, fallen ? .2f : 1.25f, z);
            var start = new Vector(x - 1, ballY, z + (name == "fallen-glance" ? -.18f : 0));
            var velocity = new Vector(speed, 0, 0);
            var spin = new Vector(0, 0, -speed / .3f);
            var world = NewtonCreate();
            try
            {
                int blocks;
                courseTorque = new Vector();
                var ball = CreateArduinoCourse(world, rows, true, start, out blocks, true);
                NewtonBodySetVelocity(ball, ref velocity);
                NewtonBodySetOmega(ball, ref spin);
                var can = CreateCan(world, NewtonMaterialGetDefaultGroupID(world), point);
                if (fallen)
                {
                    // Rotate the source X-aligned cylinder onto its side.
                    float angle = name == "fallen-end-push" ? 0f : name == "fallen-glance" ? (float)(-Math.PI * .25) : (float)(-Math.PI * .5);
                    float c = (float)Math.Cos(angle), s = (float)Math.Sin(angle);
                    NewtonBodySetMatrix(can, new float[] { c, 0, -s, 0, 0, 1, 0, 0, s, 0, c, 0, point.X, point.Y, point.Z, 1 });
                }
                var initial = DetailedBody(can);
                var frames = new List<object>();
                var cans = new[] { can };
                float throttle = 0;
                int end = fallen ? 180 : slow ? 90 : 40;
                for (int tick = 1; tick <= end; tick++)
                {
                    if (held) SetCourseControls(ref throttle, Math.PI * .5, true);
                    NewtonUpdate(world, Tick);
                    frames.Add(new { tick, ball = DetailedBody(ball), can = DetailedBody(can), pairs = DetailedPairs(ball, cans, true) });
                }
                cases.Add(new { name, level = 3, blocks, start = start.Array(), velocity = velocity.Array(), spin = spin.Array(), initial, held, frames });
            }
            finally { NewtonDestroy(world); }
        }
        Console.WriteLine(new JavaScriptSerializer { MaxJsonLength = int.MaxValue }.Serialize(new { version, dt = Tick, cases }));
    }

    private static void ArduinoCanCascade(string stockRoom, int version)
    {
        var rows = File.ReadAllLines(Path.Combine(stockRoom, "Level3_base.ASCII"));
        var east = new Vector(6, 0, 0);
        var rest = new Vector();
        var stack = CokeStack();
        var ticks = new[] { 1, 6, 7, 12, 20, 30, 45, 60, 90, 120, 180 };
        var cases = new[] {
            ImpactTrace(rows, "platform", true, new Vector(4, 1.3f, 7.5f), east, new Vector(0, 0, -20),
                new[] { new Vector(5, 1.25f, 7.5f) }, ticks, true),
            ImpactTrace(rows, "stack-low", true, new Vector(4, 1.3f, 7.5f), east, new Vector(0, 0, -20), stack, ticks, true),
            ImpactTrace(rows, "stack", true, new Vector(4, 3.5f, 7.5f), east, rest, stack, ticks, true),
            ImpactTrace(rows, "settle", true, new Vector(5, 2, 5), rest, rest, stack, ticks, true),
            ImpactTrace(rows, "drop", true, new Vector(5, 2, 5), rest, rest,
                new[] { new Vector(5.5f, 2.5f, 7.5f) }, ticks, true),
        };
        Console.WriteLine(new JavaScriptSerializer().Serialize(new { version, dt = Tick, cases }));
    }
    private static void ArduinoImpacts(string stockRoom, int version)
    {
        var two = File.ReadAllLines(Path.Combine(stockRoom, "Level2_base.ASCII"));
        var three = File.ReadAllLines(Path.Combine(stockRoom, "Level3_base.ASCII"));
        var east = new Vector(6, 0, 0);
        var rest = new Vector();
        var stack = CokeStack();
        var cases = new[] {
            ImpactTrial(two, "pair", false, new Vector(7, 2.5f, 5), east, rest,
                new Vector(8, 2.5f, 4.65f), new Vector(8, 2.5f, 5.35f)),
            ImpactTrial(two, "rolling", false, new Vector(7, .3f, 5), east, new Vector(0, 0, -20),
                new Vector(8, .3f, 4.65f), new Vector(8, .3f, 5.35f)),
            ImpactTrial(two, "open-floor", false, new Vector(2, .3f, 5), east, new Vector(0, 0, -20),
                new Vector(3, .3f, 4.65f), new Vector(3, .3f, 5.35f)),
            ImpactTrial(two, "triple", false, new Vector(7, 2.5f, 5), east, rest,
                new Vector(8, 2.9f, 5), new Vector(8, 2.3f, 4.654f), new Vector(8, 2.3f, 5.346f)),
            ImpactTrial(two, "staggered", false, new Vector(7, 2.5f, 5), east, rest,
                new Vector(8, 2.5f, 4.65f), new Vector(8.35f, 2.5f, 5.35f)),
            ImpactTrial(three, "side", true, new Vector(4, 3.5f, 7.5f), east, rest, stack[3]),
            ImpactTrial(three, "high-x", true, new Vector(4, 3.66f, 7.5f), east, rest, stack[3]),
            ImpactTrial(three, "high-z", true, new Vector(5, 3.66f, 6.5f), new Vector(0, 0, 6), rest, stack[3]),
            ImpactTrial(three, "slow", true, new Vector(4, 3.5f, 7.5f), new Vector(3, 0, 0), rest, stack[3]),
            ImpactTrial(three, "fast", true, new Vector(4, 3.5f, 7.5f), new Vector(9, 0, 0), rest, stack[3]),
            ImpactTrial(three, "rim", true, new Vector(4, 3.82f, 7.5f), east, rest, stack[3]),
            ImpactTrial(three, "miss", true, new Vector(4, 4.1f, 7.5f), east, rest, stack[3]),
            ImpactTrial(three, "platform", true, new Vector(4, 1.3f, 7.5f), east, new Vector(0, 0, -20),
                new Vector(5, 1.25f, 7.5f)),
            ImpactTrial(three, "stack-low", true, new Vector(4, 1.3f, 7.5f), east, new Vector(0, 0, -20), stack),
            ImpactTrial(three, "stack", true, new Vector(4, 3.5f, 7.5f), east, rest, stack),
        };
        Console.WriteLine(new JavaScriptSerializer().Serialize(new { version, dt = Tick, cases }));
    }

    private static void Main(string[] args)
    {
        arduino = Array.IndexOf(args, "--arduino") >= 0;
        var version = NewtonWorldGetVersion();
        if (version != 314) throw new InvalidOperationException("Expected the archived Newton 3.14 build.");

        if (args.Length > 0 && args[0] == "--arduino-crowd")
        {
            var impacts = new[] { ArduinoCrowd("pair", false), ArduinoCrowd("chain", false),
                ArduinoCrowd("pair", true), ArduinoCrowd("chain", true), ArduinoCrowd("glance", false), ArduinoCrowd("glance", true) };
            Console.WriteLine(new JavaScriptSerializer().Serialize(new { version, dt = Tick, impacts }));
            return;
        }
        if (args.Length > 0 && args[0] == "--arduino-reset")
        {
            Console.WriteLine(new JavaScriptSerializer().Serialize(new { version, dt = Tick, rescue = ArduinoReset() }));
            return;
        }
        if (args.Length == 2 && args[0] == "--arduino-can-spin")
        {
            ArduinoCanSpin(args[1], version);
            return;
        }
        if (args.Length == 2 && args[0] == "--arduino-coupled-witness")
        {
            CoupledTrials(args[1], version);
            return;
        }
        if (args.Length == 2 && args[0] == "--arduino-platform-witness")
        {
            ArduinoPlatformWitness(args[1], version);
            return;
        }
        if (args.Length == 2 && args[0] == "--arduino-can-cascade")
        {
            ArduinoCanCascade(args[1], version);
            return;
        }
        if (args.Length == 3 && args[0] == "--arduino-drive-cans-delay")
        {
            DriveArduinoCourse(args[1], new Vector(5, 2, 5), new Vector(), true, true, int.Parse(args[2], CultureInfo.InvariantCulture));
            return;
        }
        if (args.Length == 2 && args[0] == "--arduino-drive-cans-detail")
        {
            DriveArduinoCourse(args[1], new Vector(5, 2, 5), new Vector(), true, true);
            return;
        }
        if (args.Length == 2 && args[0] == "--arduino-drive-cans")
        {
            DriveArduinoCourse(args[1], new Vector(5, 2, 5), new Vector(), true);
            return;
        }
        if (args.Length == 2 && args[0] == "--arduino-response")
        {
            ArduinoResponse(args[1], version);
            return;
        }
        if (args.Length == 2 && args[0] == "--arduino-impacts")
        {
            ArduinoImpacts(args[1], version);
            return;
        }
        if (args.Length > 0 && args[0] == "--arduino-human")
        {
            var impacts = new[] { ArduinoHuman(0), ArduinoHuman(.2f), ArduinoHuman(.4f), ArduinoHuman(.65f),
                ArduinoHuman(0, true), ArduinoHuman(.4f, true) };
            Console.WriteLine(new JavaScriptSerializer().Serialize(new { version, dt = Tick, impacts }));
            return;
        }
        if (args.Length > 0 && args[0] == "--arduino-drive")
        {
            if (args.Length != 2 && args.Length != 8)
                throw new ArgumentException("Usage: --arduino-drive <ASCII file> [x y z vx vy vz]");
            var spawn = args.Length == 8 ? ParseVector(args, 2) : new Vector(5, 2, 5);
            var velocity = args.Length == 8 ? ParseVector(args, 5) : new Vector(0, 0, 0);
            DriveArduinoCourse(args[1], spawn, velocity);
            return;
        }
        if (args.Length > 0 && args[0] == "--arduino-course")
        {
            var centerSpawn = args.Length == 4 && args[3] == "--center-spawn";
            if ((!centerSpawn && args.Length != 3) || (args[2] != "true" && args[2] != "false"))
                throw new ArgumentException("Usage: --arduino-course <ASCII file> <has floor true|false> [--center-spawn]");
            Console.WriteLine(new JavaScriptSerializer().Serialize(new {
                host = "ArduinoGUI", version, dt = Tick, trace = ArduinoCourse(args[1], args[2] == "true", centerSpawn)
            }));
            return;
        }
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
