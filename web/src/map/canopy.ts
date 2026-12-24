import { MercatorCoordinate, type CustomLayerInterface, type Map as MLMap } from "maplibre-gl";
import { AmbientLight, BufferAttribute, BufferGeometry, Camera, Color, DirectionalLight, DoubleSide, Matrix4, Mesh, MeshLambertMaterial, Scene, Vector3, WebGLRenderer } from "three";
import { PALETTE } from "./cartography";
import { onSettled } from "./settled";
import { canopyTriangles, type CanopyData } from "./canopyData";

export const CANOPY_ID = "lidar-canopy";

/** A measured, simplified canopy surface. Never changes the terrain DEM. */
export function canopyLayer(data: CanopyData, id = CANOPY_ID): CustomLayerInterface {
  let map: MLMap;
  let renderer: WebGLRenderer;
  let ready = false;
  let detach = () => {};
  const scene = new Scene(), camera = new Camera();
  const origin = MercatorCoordinate.fromLngLat([data.bounds[0], data.bounds[1]]);
  const unit = origin.meterInMercatorCoordinateUnits();
  const transform = new Matrix4().makeTranslation(origin.x, origin.y, 0).scale(new Vector3(unit, -unit, unit));
  const positions = new Float32Array(data.samples.length * 3);
  const colours = new Float32Array(positions.length);
  const geometry = new BufferGeometry();
  const material = new MeshLambertMaterial({ vertexColors: true, side: DoubleSide });
  const sage = new Color(PALETTE.sage), pine = new Color(PALETTE.pine);
  data.samples.forEach((s, i) => {
    const point = MercatorCoordinate.fromLngLat([s[1], s[2]]);
    positions[i*3] = (point.x-origin.x)/unit;
    positions[i*3+1] = -(point.y-origin.y)/unit;
    // Colour reflects measured height, not a claim about tree species.
    new Color(PALETTE.olive).lerp(sage, Math.min(s[3]/12, 1)).lerp(pine, Math.min(s[3]/30, 1)).toArray(colours,i*3);
  });
  geometry.setAttribute("position", new BufferAttribute(positions,3));
  geometry.setAttribute("color", new BufferAttribute(colours,3));
  geometry.setIndex(canopyTriangles(data));
  const mesh = new Mesh(geometry,material);
  mesh.frustumCulled = false;
  scene.add(mesh, new AmbientLight(0xffffff, 1.6));
  const sun = new DirectionalLight(0xffffff, 2);
  sun.position.set(-200, -400, 800);
  scene.add(sun);
  const inView = () => map.getZoom() >= 14 && map.getPitch() >= 20 && !!map.getTerrain() &&
    map.getBounds().intersects([[data.bounds[0],data.bounds[1]],[data.bounds[2],data.bounds[3]]]);
  const anchor = () => {
    if (!inView() || !map.areTilesLoaded()) return;
    const ground = data.samples.map(s => map.queryTerrainElevation([s[1],s[2]]));
    if (ground.some(z => z === null)) { ready = false; return; }
    let changed = false;
    data.samples.forEach((s,i) => {
      // Terrain queries already include its exaggeration. Keep vegetation at real height.
      const z = Math.fround(ground[i]! + s[3]);
      if (positions[i*3+2] !== z) { positions[i*3+2]=z; changed=true; }
    });
    if (changed || !ready) {
      geometry.attributes.position.needsUpdate = true;
      geometry.computeVertexNormals();
      ready = true;
      map.triggerRepaint();
    }
  };
  return {
    id, type: "custom", renderingMode: "3d",
    onAdd(m,gl) {
      map=m;
      renderer=new WebGLRenderer({canvas:map.getCanvas(),context:gl});
      renderer.autoClear=false;
      detach=onSettled(map,anchor);
      anchor();
    },
    render(_gl,args) {
      if (!ready || !inView()) return;
      camera.projectionMatrix.fromArray(args.defaultProjectionData.mainMatrix).multiply(transform);
      renderer.resetState();
      renderer.render(scene,camera);
      renderer.resetState();
    },
    onRemove() {
      detach();
      geometry.dispose(); material.dispose(); renderer.dispose();
    },
  };
}
