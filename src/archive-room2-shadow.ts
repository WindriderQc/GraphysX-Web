import { Mesh, MeshDistanceMaterial } from "three";

export const ROOM2_SHADOW_KERNEL = "tv3d-room2";
export const ROOM2_SHADOW_LIGHT_TAG = "room2-source-light";
export const ROOM2_SHADOW_MAP_SIZE = 1024;
export const ROOM2_SHADOW_NEAR = 1;
export const ROOM2_SHADOW_FAR = 1500;

// meshlight.shade's 25 cube lookups, expressed in the reflected Web
// coordinate system. Three stores the six faces in a point-light depth atlas.
export const room2ShadowVertex = /* glsl */`
#if defined( USE_SHADOWMAP ) && NUM_POINT_LIGHT_SHADOWS > 0
  varying float gxRoom2ReceiverDepth;
#endif`;

export const room2ShadowReceiver = /* glsl */`
  gxRoom2ReceiverDepth = length( vPointShadowCoord[ 0 ].xyz ) * 0.98;`;

export const room2ShadowVisibility = /* glsl */`
  if ( receiveShadow ) {
    PointLightShadow shadowData = pointLightShadows[ 0 ];
    float depthRange = shadowData.shadowCameraFar - shadowData.shadowCameraNear;
    float depth = ( gxRoom2ReceiverDepth - shadowData.shadowCameraNear ) / depthRange;
    vec3 ray = vPointShadowCoord[ 0 ].xyz;
    float radius = length( ray );
    if ( radius >= shadowData.shadowCameraNear && radius <= shadowData.shadowCameraFar ) {
      vec3 direction = ray / radius;
      float texelY = 1.0 / ( 2.0 * shadowData.shadowMapSize.y );
      float covered = 1.0 - texture2DCompare( pointShadowMap[ 0 ], cubeToUV( direction, texelY ), depth );
      for ( int i = 0; i < 8; ++i ) {
        float offset = float( i );
        vec3 a = vec3( 2.0 + offset, -1.0 - offset, -1.0 - offset );
        vec3 b = vec3( 1.0 + offset, 2.0 + offset, 1.0 + offset );
        vec3 c = vec3( -1.0 - offset, 1.0 + offset, -2.0 - offset );
        covered += 1.0 - texture2DCompare( pointShadowMap[ 0 ], cubeToUV( direction + 0.0001 * a, texelY ), depth );
        covered += 1.0 - texture2DCompare( pointShadowMap[ 0 ], cubeToUV( direction + 0.0001 * b, texelY ), depth );
        covered += 1.0 - texture2DCompare( pointShadowMap[ 0 ], cubeToUV( direction + 0.0001 * c, texelY ), depth );
      }
      gxShadow = saturate( 1.0 - covered * ( 1.0 / 7.0 - 0.001 ) );
    }
  }`;

/** meshdeep.shade writes linearly interpolated vertex distance and clips alpha at .2. */
export function applyRoom2ShadowCaster(mesh: Mesh, enabled: boolean): void {
  const depth = mesh.customDistanceMaterial;
  if (depth?.userData.graphysxRoom2ShadowDepth === true) {
    if (enabled) return;
    depth.dispose();
    mesh.customDistanceMaterial = undefined;
  } else if (depth || !enabled) {
    return;
  }
  const distance = new MeshDistanceMaterial();
  distance.userData.graphysxRoom2ShadowDepth = true;
  distance.customProgramCacheKey = () => ROOM2_SHADOW_KERNEL;
  distance.onBeforeCompile = shader => {
    shader.vertexShader = shader.vertexShader.replace("varying vec3 vWorldPosition;", /* glsl */`
uniform vec3 referencePosition;
varying float gxRoom2CasterDepth;
varying vec3 vWorldPosition;`).replace("vWorldPosition = worldPosition.xyz;", /* glsl */`
vWorldPosition = worldPosition.xyz;
gxRoom2CasterDepth = length( vWorldPosition - referencePosition );`);
    shader.fragmentShader = shader.fragmentShader
      .replace("varying vec3 vWorldPosition;", "varying float gxRoom2CasterDepth;")
      .replace("float dist = length( vWorldPosition - referencePosition );", /* glsl */`
if ( diffuseColor.a < 0.2 ) discard;
float dist = gxRoom2CasterDepth;`);
  };
  mesh.customDistanceMaterial = distance;
}
