// Standalone CPU reference. Input is the scaled Blender Cube followed by the cases.
// Build and reproduction instructions in docs/BALLZ18_REVIVAL.md.
#include "PxPhysicsAPI.h"
#include <iostream>
#include <iomanip>
#include <string>
#include <vector>
using namespace physx;

static PxFilterFlags filter(PxFilterObjectAttributes, PxFilterData, PxFilterObjectAttributes,
    PxFilterData, PxPairFlags& flags, const void*, PxU32) {
    flags = PxPairFlag::eCONTACT_DEFAULT;
    return PxFilterFlag::eDEFAULT;
}

int main() {
    PxDefaultAllocator allocator;
    PxDefaultErrorCallback errors;
    auto* foundation = PxCreateFoundation(PX_PHYSICS_VERSION, allocator, errors);
    PxTolerancesScale scale;
    auto* physics = PxCreatePhysics(PX_PHYSICS_VERSION, *foundation, scale);
    auto* dispatcher = PxDefaultCpuDispatcherCreate(1);
    PxSceneDesc desc(scale);
    desc.cpuDispatcher = dispatcher;
    desc.filterShader = filter;
    desc.flags |= PxSceneFlag::eENABLE_PCM;
    desc.bounceThresholdVelocity = 2;
    desc.solverType = PxSolverType::ePGS;
    auto* rubber = physics->createMaterial(1, 1, .5f);
    rubber->setFrictionCombineMode(PxCombineMode::eMAX);
    auto* wood = physics->createMaterial(.45f, .45f, 0);
    auto* plain = physics->createMaterial(.6f, .6f, 0);
    unsigned nv, nt;
    if (!(std::cin >> nv >> nt) || nv > 100000 || nt > 100000) return 1;
    std::vector<PxVec3> vertices(nv);
    std::vector<unsigned> indices(nt * 3);
    for (auto& v : vertices) std::cin >> v.x >> v.y >> v.z;
    for (auto& i : indices) std::cin >> i;
    PxTriangleMeshDesc mesh;
    mesh.points.count = nv;
    mesh.points.stride = sizeof(PxVec3);
    mesh.points.data = vertices.data();
    mesh.triangles.count = nt;
    mesh.triangles.stride = 3 * sizeof(unsigned);
    mesh.triangles.data = indices.data();
    PxCookingParams params(scale);
    params.meshPreprocessParams |= PxMeshPreprocessingFlag::eWELD_VERTICES;
    params.meshWeldTolerance = .00001f;
    auto* cooking = PxCreateCooking(PX_PHYSICS_VERSION, *foundation, params);
    auto* track = cooking->createTriangleMesh(mesh, physics->getPhysicsInsertionCallback());
    if (!track) return 2;
    std::cout << std::setprecision(9);
    std::string name, target;
    PxVec3 p, v;
    float gravity;
    while (std::cin >> name >> target >> gravity >> p.x >> p.y >> p.z >> v.x >> v.y >> v.z) {
        desc.gravity = PxVec3(0, gravity, 0);
        auto* scene = physics->createScene(desc);
        auto sphere = [&](PxVec3 point) {
            auto* body = physics->createRigidDynamic(PxTransform(point));
            PxRigidActorExt::createExclusiveShape(*body, PxSphereGeometry(.5f), *rubber)->setContactOffset(.01f);
            PxRigidBodyExt::setMassAndUpdateInertia(*body, 1.f);
            body->setLinearDamping(0);
            body->setAngularDamping(.05f);
            body->setMaxAngularVelocity(25);
            body->setSleepThreshold(.005f);
            body->setSolverIterationCounts(6, 1);
            scene->addActor(*body);
            return body;
        };
        auto* ball = sphere(p);
        ball->setLinearVelocity(v);
        // Meet the second ball on the wood plane after five free steps.
        auto* rival = target == "mixed" ? sphere(PxVec3(p.x + v.x * .1f + 1, .6f, p.z)) : nullptr;
        PxRigidActor* other;
        if (target == "ball") other = sphere(PxVec3(0));
        else {
            const bool box = target == "box";
            auto* fixed = physics->createRigidStatic(PxTransform(box ? PxVec3(-5.62f,1.64f,-6.23f) : PxVec3(0)));
            auto* shape = box ? PxRigidActorExt::createExclusiveShape(*fixed, PxBoxGeometry(1,1,1), *plain)
                              : PxRigidActorExt::createExclusiveShape(*fixed, PxTriangleMeshGeometry(track), *wood);
            shape->setContactOffset(.01f);
            scene->addActor(*fixed);
            other = fixed;
        }
        for (int tick = 1; tick <= 100; tick++) {
            if (target == "drive") ball->addTorque(PxVec3(5,0,0));
            scene->simulate(.02f);
            scene->fetchResults(true);
            auto pos = ball->getGlobalPose().p, vel = ball->getLinearVelocity(), omega = ball->getAngularVelocity();
            std::cout << name << ' ' << tick << ' ' << pos.x << ' ' << pos.y << ' ' << pos.z
                      << ' ' << vel.x << ' ' << vel.y << ' ' << vel.z
                      << ' ' << omega.x << ' ' << omega.y << ' ' << omega.z << '\n';
        }
        if (rival) rival->release();
        other->release();
        ball->release();
        scene->release();
    }
    track->release();
    cooking->release();
    plain->release();
    wood->release();
    rubber->release();
    dispatcher->release();
    physics->release();
    foundation->release();
}
