// Build against Archive/Newton.bckup/source. Input is the indexed AirplaneLP
// face stream expanded to XYZ triples in original TVM order, then scenarios on stdin.
#include <Newton.h>
#include <cstdio>
#include <vector>
#include <stdexcept>

static const float step = 1.0f / 60;
static const float identity[] = {1,0,0,0, 0,1,0,0, 0,0,1,0, 0,0,0,1};

static void polygon(void*, int count, const float* points, int) {
    printf("face");
    for (int i = 0; i < 3 * count; ++i) printf(" %.9g", points[i]);
    puts("");
}

static NewtonCollision* cook(NewtonWorld* world, const std::vector<float>& xyz) {
    if (xyz.size() == 5367 * 3)
        return NewtonCreateConvexHull(world, 5367, xyz.data(), 12, .05f, 666, nullptr);
    NewtonMesh* mesh = NewtonMeshCreate(world);
    NewtonMeshBeginFace(mesh);
    for (size_t i = 0; i < xyz.size(); i += 9)
        NewtonMeshAddFace(mesh, 3, xyz.data() + i, 3 * sizeof(float), 0);
    NewtonMeshEndFace(mesh);
    NewtonCollision* hull = NewtonCreateConvexHullFromMesh(world, mesh, .05f, 666);
    NewtonMeshDestroy(mesh);
    if (!hull) throw std::runtime_error("AirplaneLP hull failed");
    return hull;
}

static NewtonBody* body(NewtonWorld* world, NewtonCollision* shape, int group,
                        float x, float y, float z, float mass, float size) {
    float matrix[] = {1,0,0,0, 0,1,0,0, 0,0,1,0, x,y,z,1};
    NewtonBody* b = NewtonCreateDynamicBody(world, shape, matrix);
    NewtonDestroyCollision(shape);
    NewtonBodySetMaterialGroupID(b, group);
    if (mass) {
        const float inertia = .7f * mass * (size * size + size * size) / 12;
        NewtonBodySetMassMatrix(b, mass, inertia, inertia, inertia);
    }
    return b;
}

static void sample(NewtonBody* b) {
    float p[4], v[4], w[4];
    NewtonBodyGetPosition(b, p);
    NewtonBodyGetVelocity(b, v);
    NewtonBodyGetOmega(b, w);
    for (auto a : {p,v,w}) printf(" %.9g %.9g %.9g", a[0], a[1], a[2]);
}

static void gravity(const NewtonBody* b, float, int) {
    float mass, x, y, z;
    NewtonBodyGetMassMatrix(b, &mass, &x, &y, &z);
    const float force[4] = {0, -9.81f * mass, 0, 0};
    NewtonBodyAddForce(b, force);
}

int main(int argc, char** argv) {
    if (argc != 2 || NewtonWorldGetVersion() != 314 || NewtonWorldFloatSize() != 4) return 1;
    FILE* input = fopen(argv[1], "rb");
    if (!input || fseek(input, 0, SEEK_END)) return 2;
    auto size = ftell(input);
    if (size != 9202 * 36 && size != 5367 * 12) return 2;
    rewind(input);
    std::vector<float> xyz(size / 4);
    if (fread(xyz.data(), sizeof(float), xyz.size(), input) != xyz.size()) return 2;
    fclose(input);
    bool first = true;
    int obstacle; // 0 aircraft, 1 wall, 2 floor vs ball, 3 floor vs aircraft
    float start[3], velocity[4] = {}, spin[4] = {}, planeSpin[4] = {};
    char name[64];
    while (scanf("%63s %d %f %f %f %f %f %f %f %f", name, &obstacle, start, start+1, start+2,
                 velocity, velocity+1, velocity+2, spin+1, planeSpin+1) == 10) {
        NewtonWorld* world = NewtonCreate();
        NewtonSetThreadsCount(world, 1);
        const int def = NewtonMaterialGetDefaultGroupID(world);
        NewtonMaterialSetDefaultSoftness(world, def, def, .05f);
        NewtonMaterialSetDefaultElasticity(world, def, def, .4f);
        NewtonMaterialSetDefaultFriction(world, def, def, 1, .5f);
        const int ball = NewtonMaterialCreateGroupID(world);
        NewtonMaterialCreateGroupID(world); // HUMAN
        NewtonMaterialCreateGroupID(world); // FINISH
        const int ground = NewtonMaterialCreateGroupID(world);
        const int barrier = NewtonMaterialCreateGroupID(world);
        NewtonMaterialSetDefaultElasticity(world, 1, 4, .3f);
        NewtonMaterialSetDefaultFriction(world, barrier, ball, 1.1f, .8f);
        NewtonBody* target;
        if (obstacle >= 2) {
            target = body(world, NewtonCreateBox(world, 40, 2, 40, 0, nullptr), ground, 20, -1.05f, 20, 0, 1);
        } else if (obstacle == 1) {
            target = body(world, NewtonCreateBox(world, 1, 4, 64, 0, nullptr), barrier, .5f, .5f, 0, 0, 1);
        } else {
            NewtonCollision* hull = cook(world, xyz);
            if (first) NewtonCollisionForEachPolygonDo(hull, identity, polygon, nullptr);
            first = false;
            target = body(world, hull, def, 0, 0, 0, 2, 1);
            NewtonBodySetOmega(target, planeSpin);
        }
        auto player = obstacle >= 3
            ? body(world, cook(world, xyz), def, start[0], start[1], start[2], 2, 1)
            : body(world, NewtonCreateSphere(world, .3f, 0, nullptr), ball, start[0], start[1], start[2], 1, .3f);
        if (obstacle >= 2) NewtonBodySetForceAndTorqueCallback(player, gravity);
        NewtonBodySetVelocity(player, velocity);
        NewtonBodySetOmega(player, spin);
        printf("case %s %.9g %.9g\n", name, NewtonBodyGetMaxRotationPerStep(player), NewtonBodyGetMaxRotationPerStep(target));
        // Zero external forces isolate momentum exchange from the board and spline.
        // Target 4 repeats the aircraft drop through five seconds of floor contacts.
        for (int t = 0; t <= (obstacle == 4 ? 300 : 72); ++t) {
            if (t) NewtonUpdate(world, step);
            auto j = NewtonBodyGetFirstContactJoint(player);
            printf("%d %d", t, j && NewtonJointIsActive(j) ? NewtonContactJointGetContactCount(j) : 0);
            sample(player);
            sample(target);
            puts("");
        }
        NewtonDestroy(world);
    }
    return 0;
}
