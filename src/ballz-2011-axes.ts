import { BufferGeometry, Float32BufferAttribute, LineBasicMaterial, LineSegments, type Object3D } from "three";

// Scene.cpp::DrawTV3DAxis and DrawMeshAxis use the same world axes,
// regardless of the rotation of CLBallZ::clCtrl. Reflect native +Z.
export function mountBallz2011Axes(scene: Object3D, subject: Object3D, subscribe: (update: () => void) => () => void) {
  const material = new LineBasicMaterial({ vertexColors: true, toneMapped: false });
  const axes = (length: number, moving: boolean) => {
    const positions = [0,0,0, length,0,0, 0,0,0, 0,length,0, 0,0,0, 0,0,-length];
    const colors = [1,1,1, 1,1,1, 0,1,0, 0,1,0, 1,0,0, 1,0,0];
    if (moving) {
      // CLBallZ::ManageInput draws the pre-multiplier vector at twice its length.
      positions.push(0,0,0, 20,0,0);
      colors.push(0,1,1, 0,1,1);
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    const lines = new LineSegments(geometry, material);
    lines.name = moving ? "BallZ 2011 · Ctrl axes" : "BallZ 2011 · World axes";
    scene.add(lines);
    return lines;
  };
  const world = axes(10000, false), ctrl = axes(100, true);
  const update = () => { subject.getWorldPosition(ctrl.position); };
  update();
  const unsubscribe = subscribe(update);
  return () => {
    unsubscribe();
    scene.remove(world, ctrl);
    world.geometry.dispose();
    ctrl.geometry.dispose();
    material.dispose();
  };
}
