// Only newly composed Suzanne bodies opt into the archived integrator.
// Old documents retain their own solver parameters and steering cap.
export const SCENE3D_LANDING_TAG = "scene3d-airframe-landing";
export const SCENE3D_ROTATION_TAG = "scene3d-newton-rotation";

// dgDynamicBody::AddDampingAcceleration uses (1 - 0.02 * d)^(1/(120*dt)).
// Rapier attenuates by 1 / (1 + dt * d). Match one undriven 60 Hz step.
export const SCENE3D_DAMPING = 60 * (1 / Math.sqrt(1 - .02 * .1045) - 1);
