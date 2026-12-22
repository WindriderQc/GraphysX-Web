import { AdditiveBlending, Group, LinearMipmapLinearFilter, Mesh, MeshBasicMaterial, Quaternion, ShaderMaterial, SphereGeometry, SRGBColorSpace, TextureLoader, Vector3, type Texture } from "three";
import { STATION_TEXTURES, HOME } from "./station-assets";
import { earthFixedVector } from "./sun-position";

/**
 * The Earth seen from the Moon: real day and night (the globe is turned so the subsolar point
 * faces the Sun), city lights only on the night side, a glint on the oceans, a warm band at the
 * terminator, a lit cloud layer and a thin atmosphere. Three meshes, three draw calls.
 */
export interface StationEarth {
  group: Group;
  /** The rotating globe (surface, clouds, home light). Orient it with `earthOrientation`. */
  globe: Group;
  radius: number;
  ready: Promise<void>;
  status(): "loading" | "ready" | "error";
  /** Widths of the surface maps in use (8192 and 4096 when the HD maps loaded), null until ready. */
  mapWidths(): { day: number; night: number } | null;
  setSunDirection(direction: Vector3): void;
  setOrientation(rotation: Quaternion): void;
  /** Replace the cloud layer (Core's dated map); the Earth keeps its previous layer until then. */
  setCloudMap(texture: Texture): void;
  tick(elapsedSeconds: number): void;
  dispose(): void;
}

const VERTEX = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPositionW;
void main() {
  vUv = uv;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  vec4 world = modelMatrix * vec4(position, 1.0);
  vPositionW = world.xyz;
  gl_Position = projectionMatrix * viewMatrix * world;
}`;

const SURFACE = /* glsl */ `
uniform sampler2D dayMap;
uniform sampler2D nightMap;
uniform sampler2D oceanMap;
uniform vec3 sunDirection;
uniform float nightStrength;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPositionW;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 L = normalize(sunDirection);
  vec3 V = normalize(cameraPosition - vPositionW);
  float ndl = dot(N, L);
  float lit = smoothstep(-0.10, 0.22, ndl);
  vec3 day = texture2D(dayMap, vUv).rgb;
  float ocean = texture2D(oceanMap, vUv).r;
  vec3 color = day * (0.012 + 1.3 * max(ndl, 0.0));
  vec3 H = normalize(L + V);
  color += vec3(1.0, 0.94, 0.82) * pow(max(dot(N, H), 0.0), 160.0) * ocean * 0.45 * step(0.0, ndl);
  color += vec3(0.95, 0.42, 0.16) * 0.025 * exp(-pow(ndl * 12.0, 2.0)) * smoothstep(-0.12, 0.04, ndl);
  vec3 night = texture2D(nightMap, vUv).rgb;
  color += night * vec3(1.0, 0.76, 0.48) * nightStrength * (1.0 - lit);
  gl_FragColor = vec4(color, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const CLOUDS = /* glsl */ `
uniform sampler2D cloudMap;
uniform vec3 sunDirection;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPositionW;
void main() {
  vec3 N = normalize(vNormalW);
  float ndl = dot(N, normalize(sunDirection));
  // Cover from alpha (a PNG map) or brightness (a greyscale JPEG such as the live EUMETSAT map).
  vec4 cloud = texture2D(cloudMap, vUv);
  float alpha = min(cloud.a, cloud.r);
  vec3 color = vec3(1.0) * (0.02 + 1.15 * max(ndl, 0.0));
  gl_FragColor = vec4(color, alpha * smoothstep(-0.18, 0.12, ndl) * 0.9);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`;

const ATMOSPHERE = /* glsl */ `
uniform vec3 sunDirection;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPositionW;
void main() {
  vec3 N = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vPositionW);
  float fresnel = pow(1.0 - max(dot(N, V), 0.0), 4.0);
  float sun = smoothstep(-0.35, 0.55, dot(N, normalize(sunDirection)));
  vec3 tint = mix(vec3(0.22, 0.42, 1.0), vec3(0.55, 0.78, 1.0), sun);
  gl_FragColor = vec4(tint * fresnel * (0.01 + 1.1 * sun), 1.0);
  #include <colorspace_fragment>
}`;

export function createEarth(options: { radius?: number; sunDirection: Vector3 }): StationEarth {
  const radius = options.radius ?? 3.2;
  const sun = { value: options.sunDirection.clone().normalize() };
  const loader = new TextureLoader();
  const textures: Texture[] = [];
  let state: "loading" | "ready" | "error" = "loading";

  const load = (url: string, color: boolean): Promise<Texture> => new Promise((resolve, reject) => {
    loader.load(url, (texture) => {
      if (color) texture.colorSpace = SRGBColorSpace;
      texture.anisotropy = 4;
      texture.minFilter = LinearMipmapLinearFilter;
      textures.push(texture);
      resolve(texture);
    }, undefined, () => reject(new Error(`Texture failed: ${url}`)));
  });

  const surfaceMaterial = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: SURFACE,
    uniforms: { dayMap: { value: null }, nightMap: { value: null }, oceanMap: { value: null }, sunDirection: sun, nightStrength: { value: 1.55 } },
  });
  const cloudMaterial = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: CLOUDS,
    uniforms: { cloudMap: { value: null }, sunDirection: sun },
    transparent: true,
    depthWrite: false,
  });
  const atmosphereMaterial = new ShaderMaterial({
    vertexShader: VERTEX,
    fragmentShader: ATMOSPHERE,
    uniforms: { sunDirection: sun },
    transparent: true,
    depthWrite: false,
    blending: AdditiveBlending,
  });

  const group = new Group();
  group.name = "Station.Earth";
  const globe = new Group();
  globe.name = "Station.Globe";
  group.add(globe);

  const surface = new Mesh(new SphereGeometry(radius, 96, 64), surfaceMaterial);
  surface.name = "Station.EarthSurface";
  surface.visible = false; // Shown once its maps are loaded, never as a black ball.
  const clouds = new Mesh(new SphereGeometry(radius * 1.012, 80, 56), cloudMaterial);
  clouds.name = "Station.EarthClouds";
  clouds.visible = false;
  clouds.renderOrder = 1;
  globe.add(surface, clouds);

  const atmosphere = new Mesh(new SphereGeometry(radius * 1.025, 72, 48), atmosphereMaterial);
  atmosphere.name = "Station.Atmosphere";
  atmosphere.renderOrder = 2;
  group.add(atmosphere);

  // The home light: Québec City, a small point that breathes slowly. Cyan, not warm: a warm point
  // was lost among the city lights at night (eighth headset test).
  const homeMaterial = new MeshBasicMaterial({ color: "#3ff4ff", transparent: true, blending: AdditiveBlending, depthWrite: false });
  const home = new Mesh(new SphereGeometry(radius * 0.011, 16, 12), homeMaterial);
  home.name = "Station.HomeLight";
  home.position.copy(earthFixedVector(HOME.latDeg, HOME.lonDeg).multiplyScalar(radius * 1.003));
  home.renderOrder = 3;
  globe.add(home);

  let liveClouds = false;
  // The clouds load on their own: a missing cloud map must never cost the Earth its surface
  // (seen on Core on 21 December, where the 4K map was not relayed yet and the globe stayed bare).
  load(STATION_TEXTURES.earthClouds, true)
    .catch(() => load(STATION_TEXTURES.earthCloudsFallback, true))
    .then((cloud) => {
      if (liveClouds) { cloud.dispose(); return; }
      cloudMaterial.uniforms.cloudMap.value = cloud;
      clouds.visible = surface.visible;
    }, () => { /* No fixed clouds: the live map, if any, still takes their place. */ });
  const ready = Promise.all([
    // The 8K day and 4K night maps, each with the recovered map behind it (Core relays only the
    // assets it lists, so the Core-served page may not have the new ones yet).
    load(STATION_TEXTURES.earthDay, true).catch(() => load(STATION_TEXTURES.earthDayFallback, true)),
    load(STATION_TEXTURES.earthNight, true).catch(() => load(STATION_TEXTURES.earthNightFallback, true)),
    load(STATION_TEXTURES.earthOcean, false),
  ]).then(([day, night, ocean]) => {
    surfaceMaterial.uniforms.dayMap.value = day;
    surfaceMaterial.uniforms.nightMap.value = night;
    surfaceMaterial.uniforms.oceanMap.value = ocean;
    surface.visible = true;
    clouds.visible = cloudMaterial.uniforms.cloudMap.value !== null;
    state = "ready";
  }, (error: unknown) => {
    state = "error";
    throw error;
  });

  return {
    group,
    globe,
    radius,
    ready,
    status: () => state,
    mapWidths() {
      const width = (texture: unknown) => ((texture as Texture | null)?.image as { width?: number } | undefined)?.width ?? 0;
      return state === "ready" ? { day: width(surfaceMaterial.uniforms.dayMap.value), night: width(surfaceMaterial.uniforms.nightMap.value) } : null;
    },
    setSunDirection(direction) { sun.value.copy(direction).normalize(); },
    setOrientation(rotation) { globe.quaternion.copy(rotation); },
    setCloudMap(texture) {
      const previous = cloudMaterial.uniforms.cloudMap.value as Texture | null;
      cloudMaterial.uniforms.cloudMap.value = texture;
      textures.push(texture);
      if (previous && previous !== texture && liveClouds) previous.dispose();
      liveClouds = true;
      clouds.visible = surface.visible;
    },
    tick(elapsed) { homeMaterial.opacity = 0.7 + Math.sin(elapsed * 1.6) * 0.3; },
    dispose() {
      for (const mesh of [surface, clouds, atmosphere, home]) mesh.geometry.dispose();
      for (const material of [surfaceMaterial, cloudMaterial, atmosphereMaterial, homeMaterial]) material.dispose();
      for (const texture of textures) texture.dispose();
      group.removeFromParent();
    },
  };
}
