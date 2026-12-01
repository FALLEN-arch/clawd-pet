// Hats and face items. Each builder returns a fresh Group, so the same builders can also draw thumbnails.
import {
  Box3, CircleGeometry, ConeGeometry, CylinderGeometry, DirectionalLight, DoubleSide, Group, HemisphereLight, IcosahedronGeometry, Mesh,
  MeshStandardMaterial, OctahedronGeometry, PerspectiveCamera, PlaneGeometry, Scene, Sphere, SphereGeometry, TorusGeometry, Vector3,
} from 'three';
import { sfx } from './audio.js';
import { canvasTexture, disposeObject, leafMaterial, roundedBox, standard, stemMaterial } from './world.js';

export const HATS = [
  ['none', 'None', '∅'],
  ['party', 'Party', '🎉'],
  ['wizard', 'Wizard', '🧙'],
  ['crown', 'Crown', '👑'],
  ['beanie', 'Beanie', '🧶'],
  ['headphones', 'Phones', '🎧'],
  ['flower', 'Flower', '🌼'],
  ['halo', 'Halo', '😇'],
];

export const FACES = [
  ['none', 'None', '∅'],
  ['sunglasses', 'Shades', '😎'],
  ['nerd', 'Nerd', '🤓'],
  ['bowtie', 'Bowtie', '🎀'],
  ['mustache', 'Stache', '🥸'],
  ['vader', 'Vader', '🪖'],
];

export const HANDS = [
  ['none', 'None', '∅'],
  ['saber', 'Saber', '⚔️'],
  ['balloon', 'Balloon', '🎈'],
  ['umbrella', 'Umbrella', '☂️'],
  ['mug', 'Mug', '☕'],
];

export const HAT_LINES = {
  party: 'is it my birthday? 🎉',
  wizard: 'i know one spell. it is this hat.',
  crown: 'king of the rug 👑',
  beanie: 'my head is a warm loaf',
  headphones: "can't hear you. still purring. 🎧",
  flower: '🌼 it smells like outside',
  halo: 'i did nothing wrong 😇',
  none: 'my head is out',
};

export const FACE_LINES = {
  sunglasses: 'the lamp is very bright 😎',
  nerd: 'i have read one (1) book 🤓',
  bowtie: 'i am going somewhere nice',
  mustache: 'i am someone else now 🥸',
  vader: 'i find your lack of treats disturbing.',
  none: 'just my face again',
};

export const HAND_LINES = {
  saber: 'this is the way ⚔️',
  balloon: 'look what i found! 🎈',
  umbrella: 'ready for rain ☂️',
  mug: 'morning coffee ☕',
  none: 'hands are free again',
};

const BODY_DEPTH = 1.3;
const BODY_HEIGHT = 1.5;

// Where a butterfly lands on each hat, as an offset from the top of his head.
const PERCHES = {
  none: [0.45, 0.04, 0.15],
  party: [-0.5, 0.04, 0.15],
  wizard: [0.74, 0.09, 0.25],
  crown: [0.9, 0.04, 0.2],
  beanie: [0.5, 0.45, 0.1],
  headphones: [0.3, 0.2, 0],
  flower: [0.5, 0.04, 0.15],
  halo: [0.45, 0.04, 0.15],
};

export function perchFor(hat) {
  const [x, y, z] = PERCHES[hat] || PERCHES.none;
  return new Vector3(x, BODY_HEIGHT + y, z);
}

const gold = standard(0xf2c14e, { metalness: 0.55, roughness: 0.3 });
const dark = standard(0x2b2118, { roughness: 0.5 });
const partyStripes = canvasTexture((g) => {
  for (let i = 0; i < 8; i++) {
    g.fillStyle = i % 2 ? '#FFFFFF' : '#E8607A';
    g.fillRect(0, i * 16, 128, 16);
  }
});

export const disposeOutfit = (outfit) => disposeObject(outfit, [gold, dark, leafMaterial, stemMaterial]);

export function buildHat(id) {
  const hat = new Group();
  if (id === 'party') {
    const cone = new Mesh(new ConeGeometry(0.3, 0.75, 24), standard(0xffffff, { map: partyStripes }));
    cone.position.y = 0.375;
    cone.castShadow = true;
    const pompom = new Mesh(new IcosahedronGeometry(0.1, 1), standard(0xf2c14e));
    pompom.position.y = 0.78;
    hat.add(cone, pompom);
    hat.position.set(0.45, 0, -0.05);
    hat.rotation.z = -0.18;
  } else if (id === 'wizard') {
    const felt = standard(0x3e4fa3, { flatShading: true });
    const brim = new Mesh(new CylinderGeometry(0.85, 0.85, 0.06, 8), felt);
    brim.position.y = 0.03;
    brim.castShadow = true;
    const cone = new Mesh(new ConeGeometry(0.55, 1.2, 8), felt);
    cone.position.y = 0.66;
    cone.castShadow = true;
    const band = new Mesh(new CylinderGeometry(0.5, 0.53, 0.1, 8), gold);
    band.position.y = 0.14;
    hat.add(brim, cone, band);
    [[0.4, 0], [0.65, 1.2], [0.85, -0.9], [0.5, 2.4]].forEach(([height, angle]) => {
      const radius = 0.55 * (1 - (height - 0.06) / 1.2) + 0.02;
      const star = new Mesh(new OctahedronGeometry(0.065), standard(0xf2c14e, { emissive: 0xf2c14e, emissiveIntensity: 0.5 }));
      star.position.set(Math.sin(angle) * radius, height, Math.cos(angle) * radius);
      hat.add(star);
    });
    hat.rotation.z = 0.06;
  } else if (id === 'crown') {
    hat.add(
      roundedBox(1.1, 0.22, 0.07, gold, 0, 0.11, 0.38),
      roundedBox(1.1, 0.22, 0.07, gold, 0, 0.11, -0.38),
      roundedBox(0.07, 0.22, 0.76, gold, 0.55, 0.11, 0),
      roundedBox(0.07, 0.22, 0.76, gold, -0.55, 0.11, 0),
    );
    for (const z of [0.38, -0.38]) {
      for (const x of [-0.42, -0.14, 0.14, 0.42]) {
        const point = roundedBox(0.13, 0.13, 0.05, gold, x, 0.27, z);
        point.rotation.z = Math.PI / 4;
        hat.add(point);
      }
    }
    hat.add(
      roundedBox(0.11, 0.11, 0.04, standard(0xd8344a, { roughness: 0.2 }), 0, 0.11, 0.42),
      roundedBox(0.08, 0.08, 0.04, standard(0x3e7bd8, { roughness: 0.2 }), -0.32, 0.11, 0.42),
      roundedBox(0.08, 0.08, 0.04, standard(0x3e7bd8, { roughness: 0.2 }), 0.32, 0.11, 0.42),
    );
  } else if (id === 'beanie') {
    hat.add(
      roundedBox(2, 0.42, 1.12, standard(0x5e8fd0, { roughness: 0.9 }), 0, 0.21, 0),
      roundedBox(2.1, 0.2, 1.2, standard(0x4b78b8, { roughness: 0.9 }), 0, 0.08, 0),
    );
    const bobble = new Mesh(new IcosahedronGeometry(0.2, 1), standard(0xf4efe6, { roughness: 1 }));
    bobble.position.y = 0.55;
    bobble.castShadow = true;
    hat.add(bobble);
  } else if (id === 'headphones') {
    const cup = standard(0xf4efe6);
    const pad = standard(0xb85e40);
    hat.add(roundedBox(2.52, 0.12, 0.22, dark, 0, 0.14, 0));
    for (const side of [-1, 1]) {
      hat.add(
        roundedBox(0.12, 0.5, 0.22, dark, side * 1.26, -0.08, 0),
        roundedBox(0.22, 0.56, 0.62, cup, side * 1.31, -0.5, 0),
        roundedBox(0.06, 0.36, 0.42, pad, side * 1.43, -0.5, 0),
      );
    }
  } else if (id === 'flower') {
    hat.add(roundedBox(0.06, 0.38, 0.06, stemMaterial, 0, 0.19, 0));
    const leaf = roundedBox(0.2, 0.06, 0.1, leafMaterial, 0.09, 0.15, 0);
    leaf.rotation.z = 0.5;
    hat.add(leaf);
    hat.add(roundedBox(0.16, 0.16, 0.08, standard(0xf2c14e), 0, 0.47, 0));
    for (let i = 0; i < 6; i++) {
      const angle = (i / 6) * Math.PI * 2;
      hat.add(roundedBox(0.14, 0.14, 0.06, standard(i % 2 ? 0xffffff : 0xf6b6c8), Math.cos(angle) * 0.16, 0.47 + Math.sin(angle) * 0.16, -0.01));
    }
    hat.position.set(-0.55, 0, 0.15);
    hat.rotation.z = 0.15;
  } else if (id === 'halo') {
    const ring = new Mesh(new TorusGeometry(0.45, 0.055, 10, 40), standard(0xf7d774, { emissive: 0xf2c14e, emissiveIntensity: 0.9, roughness: 0.3 }));
    ring.rotation.x = Math.PI / 2;
    ring.position.y = 0.5;
    hat.add(ring);
    hat.userData.halo = ring;
  }
  return hat;
}

export function buildFace(id, face = new Group()) {
  const front = BODY_DEPTH / 2;
  const glassesArms = () => {
    for (const side of [-1, 1]) {
      face.add(
        roundedBox(0.42, 0.06, 0.04, dark, side * 0.99, 1.12, front + 0.04),
        roundedBox(0.05, 0.06, 0.7, dark, side * 1.22, 1.12, 0.3),
      );
    }
  };
  if (id === 'sunglasses') {
    const lens = standard(0x111111, { roughness: 0.12, metalness: 0.45 });
    for (const side of [-1, 1]) face.add(roundedBox(0.46, 0.34, 0.05, lens, side * 0.55, 1.03, front + 0.06));
    face.add(roundedBox(0.26, 0.07, 0.04, dark, 0, 1.1, front + 0.06));
    glassesArms();
  } else if (id === 'nerd') {
    const glass = new MeshStandardMaterial({ color: 0xbfe3ff, transparent: true, opacity: 0.22, roughness: 0.1 });
    for (const side of [-1, 1]) {
      const x = side * 0.55;
      face.add(
        roundedBox(0.5, 0.055, 0.04, dark, x, 1.29, front + 0.05),
        roundedBox(0.5, 0.055, 0.04, dark, x, 0.77, front + 0.05),
        roundedBox(0.055, 0.55, 0.04, dark, x - 0.25, 1.03, front + 0.05),
        roundedBox(0.055, 0.55, 0.04, dark, x + 0.25, 1.03, front + 0.05),
      );
      const pane = new Mesh(new PlaneGeometry(0.46, 0.48), glass);
      pane.position.set(x, 1.03, front + 0.05);
      face.add(pane);
    }
    face.add(roundedBox(0.18, 0.055, 0.04, dark, 0, 1.1, front + 0.05));
    glassesArms();
  } else if (id === 'bowtie') {
    const ribbon = standard(0xc8423b);
    face.add(roundedBox(0.13, 0.13, 0.09, ribbon, 0, 0.3, front + 0.05));
    for (const side of [-1, 1]) {
      const wing = roundedBox(0.22, 0.22, 0.06, ribbon, side * 0.17, 0.3, front + 0.03);
      wing.rotation.z = Math.PI / 4;
      wing.scale.x = 1.15;
      face.add(wing);
    }
  } else if (id === 'mustache') {
    for (const side of [-1, 1]) {
      const curl = roundedBox(0.34, 0.1, 0.05, dark, side * 0.18, 0.7, front + 0.03);
      curl.rotation.z = side * 0.28;
      face.add(curl);
      face.add(roundedBox(0.09, 0.12, 0.05, dark, side * 0.36, 0.8, front + 0.03));
    }
  } else if (id === 'vader') {
    const shell = standard(0x17181d, { roughness: 0.32, metalness: 0.35 });
    const gloss = standard(0x0c0d11, { roughness: 0.14, metalness: 0.5 });
    const lens = standard(0x2a0c0c, { roughness: 0.08, metalness: 0.6 });
    const silver = standard(0x9aa1a8, { roughness: 0.35, metalness: 0.75 });

    // Helmet: a black band that caps his head (top at 1.55, deliberately above
    // the body's own top face at 1.5 so the two black/orange tops never share a
    // plane and z-fight) with a full dome sunk into it. The dome is a whole
    // sphere rather than a hemisphere so its underside cannot be seen, and it
    // is wide enough to cover the band's top from above. The band's lower edge
    // sits at 1.0: his waving arms reach about 0.95, so a lower skirt would be
    // poked through every time he waves or dances.
    face.add(roundedBox(2.46, 0.55, 1.34, shell, 0, 1.275, 0));
    const dome = new Mesh(new SphereGeometry(1, 28, 16), shell);
    dome.scale.set(1.3, 0.3, 0.75);
    dome.position.y = 1.5;
    dome.castShadow = true;
    face.add(dome);
    // Cheek flares wrap the sides so the helmet meets the faceplate. They start
    // at the same 1.0 line as the band (above the arm swing) and reach back far
    // enough to touch the faceplate, so no strip of orange shows between them.
    for (const side of [-1, 1]) face.add(roundedBox(0.3, 0.46, 1.2, shell, side * 1.19, 1.23, 0));

    // Faceplate over his whole front, hiding the eyes behind it. It stops at
    // 1.46 so its top edge stays below the body's top face; the band fills the
    // strip above it. It is wide enough (2.32) to cover the rounded front
    // corners, so no orange shows at the sides of the mask.
    face.add(roundedBox(2.32, 1.0, 0.14, gloss, 0, 0.96, front + 0.015));

    // Lenses: bigger than his real eyes and tilted inward for the scowl.
    for (const side of [-1, 1]) {
      const tilt = side * 0.1;
      const rim = roundedBox(0.74, 0.56, 0.05, shell, side * 0.44, 1.12, front + 0.07);
      rim.rotation.z = tilt;
      const eye = roundedBox(0.62, 0.44, 0.09, lens, side * 0.44, 1.12, front + 0.095);
      eye.rotation.z = tilt;
      face.add(rim, eye);
    }

    // Nose ridge and the triangular breathing grille.
    face.add(roundedBox(0.14, 0.3, 0.08, silver, 0, 0.95, front + 0.09));
    [[0.6, 0.74], [0.46, 0.65], [0.32, 0.56]].forEach(([width, y]) => {
      face.add(roundedBox(width, 0.055, 0.06, silver, 0, y, front + 0.1));
    });

    // Angled cheek tusks.
    for (const side of [-1, 1]) {
      const tusk = roundedBox(0.34, 0.075, 0.07, silver, side * 0.44, 0.56, front + 0.09);
      tusk.rotation.z = side * 0.5;
      face.add(tusk);
    }
  }
  return face;
}

// A hand item is built around the origin at his palm and points along -y (down his arm),
// so rotating the arm pivot swings it. Anything that should idle-animate hangs off
// item.userData.animate(dt, time); see the balloon's bob and the mug's steam timer.
// The saber's blade/tip are toggled by igniteHandItem instead.
export function buildHandItem(id) {
  const item = new Group();
  if (id === 'saber') {
    const metal = standard(0x8d8d94, { metalness: 0.7, roughness: 0.35 });
    const grip = standard(0x2b2118, { roughness: 0.85 });
    // Hilt: a short silver shaft with a dark grip band and an emitter shroud.
    item.add(
      roundedBox(0.09, 0.5, 0.09, metal, 0, -0.08, 0),
      roundedBox(0.105, 0.16, 0.105, grip, 0, -0.3, 0),
      roundedBox(0.12, 0.08, 0.12, metal, 0, 0.16, 0),
    );
    // The blade: emissive red, gently pulsing, hidden until ignited.
    const blade = new Mesh(
      new CylinderGeometry(0.035, 0.035, 1.15, 10),
      standard(0xff2a2a, { emissive: 0xff2a2a, emissiveIntensity: 1.6, roughness: 0.4 }),
    );
    blade.position.y = 0.755;
    item.add(blade);
    const tip = new Mesh(
      new SphereGeometry(0.035, 10, 8),
      standard(0xff2a2a, { emissive: 0xff2a2a, emissiveIntensity: 1.6, roughness: 0.4 }),
    );
    tip.position.y = 1.33;
    item.add(tip);
    item.userData.blade = blade;
    item.userData.tip = tip;
    item.userData.id = 'saber';
  } else if (id === 'balloon') {
    // A red balloon on a string: the string anchors at his paw, the balloon bobs above.
    const RED = standard(0xd9455f, { roughness: 0.25 });
    const knot = new Mesh(new SphereGeometry(0.05, 8, 6), RED);
    knot.position.y = 0.42;
    const balloon = new Mesh(new SphereGeometry(0.34, 24, 20), RED);
    balloon.scale.set(1, 1.18, 1);
    balloon.position.y = 0.8;
    balloon.castShadow = true;
    const string = new Mesh(
      new CylinderGeometry(0.012, 0.012, 0.75, 6),
      standard(0xf4efe6, { roughness: 0.9 }),
    );
    string.position.y = 0.4;
    item.add(knot, balloon, string);
    let boingIn = 5 + Math.random() * 5;
    let wobble = 0;
    item.userData.animate = (dt, time) => {
      balloon.position.x = Math.sin(time * 1.1) * 0.08;
      balloon.position.z = Math.cos(time * 0.9) * 0.06;
      string.rotation.x = balloon.position.x * 0.4;
      string.rotation.z = -balloon.position.z * 0.4;
      // Every so often the balloon gives a little rubbery boing.
      boingIn -= dt;
      if (boingIn <= 0) {
        boingIn = 7 + Math.random() * 6;
        wobble = 1;
        sfx.boing();
      }
      wobble = Math.max(0, wobble - dt * 3.2);
      const squash = Math.sin(wobble * Math.PI) * wobble;
      balloon.scale.set(1 + squash * 0.05, 1.18 - squash * 0.08, 1 + squash * 0.05);
    };
  } else if (id === 'umbrella') {
    // A closed umbrella: shaft down along the arm, furled canopy, wooden hook handle.
    const canopy = standard(0x3e4fa3, { roughness: 0.55, side: DoubleSide });
    const shaft = new Mesh(
      new CylinderGeometry(0.025, 0.025, 1.0, 8),
      standard(0xb85e40, { roughness: 0.5 }),
    );
    shaft.position.y = 0.5;
    const canopyClosed = new Mesh(new ConeGeometry(0.16, 0.6, 12, 1, true), canopy);
    canopyClosed.position.y = 0.85;
    const handle = new Mesh(new TorusGeometry(0.09, 0.022, 8, 16, Math.PI * 1.4), standard(0xb85e40, { roughness: 0.5 }));
    handle.position.set(0, 0, 0.07);
    handle.rotation.set(0, 0, -0.35);
    item.add(shaft, canopyClosed, handle);
    // Weather (or anything) can swap in a wide open canopy via userData.open().
    item.userData.open = () => {
      canopyClosed.visible = false;
      if (!item.userData.canopyOpen) {
        const opened = new Mesh(new ConeGeometry(0.9, 0.4, 12, 1, true), canopy);
        opened.position.y = 0.98;
        item.add(opened);
        item.userData.canopyOpen = opened;
      }
      if (item.userData.canopyOpen) item.userData.canopyOpen.visible = true;
    };
    item.userData.close = () => {
      canopyClosed.visible = true;
      if (item.userData.canopyOpen) item.userData.canopyOpen.visible = false;
    };
    item.userData.id = 'umbrella';
  } else if (id === 'mug') {
    // A coffee mug with a little handle, cradled in his paw.
    const mugMat = standard(0xf4efe6, { roughness: 0.4 });
    const mug = new Mesh(new CylinderGeometry(0.16, 0.14, 0.26, 20), mugMat);
    mug.position.set(0.1, 0.13, -0.04);
    mug.castShadow = true;
    const coffee = new Mesh(
      new CircleGeometry(0.14, 20),
      standard(0x4a2e1e, { roughness: 0.25 }),
    );
    coffee.rotation.x = -Math.PI / 2;
    coffee.position.set(0.1, 0.24, -0.04);
    const handle = new Mesh(new TorusGeometry(0.09, 0.03, 8, 16), mugMat);
    handle.position.set(0.28, 0.13, -0.04);
    item.add(mug, coffee, handle);
    // Every so often he takes a sip: a small tilt toward himself and a slurp.
    let sipIn = 6 + Math.random() * 6;
    let sipTime = -1;
    item.userData.animate = (dt) => {
      if (sipTime >= 0) {
        sipTime += dt;
        const progress = sipTime / 0.7;
        item.rotation.x = -Math.sin(Math.min(1, progress) * Math.PI) * 0.45;
        if (progress >= 1) {
          sipTime = -1;
          item.rotation.x = 0;
        }
      } else {
        sipIn -= dt;
        if (sipIn <= 0) {
          sipIn = 10 + Math.random() * 10;
          sipTime = 0;
          sfx.sip();
        }
      }
    };
    item.userData.id = 'mug';
  }
  return item;
}

export function drawOutfitThumbnail(thumbRenderer, outfit, target) {
  const stage = new Scene();
  stage.add(new HemisphereLight(0xffffff, 0xb8b8b8, 2.2));
  const light = new DirectionalLight(0xffffff, 2);
  light.position.set(2, 4, 5);
  stage.add(light);
  stage.add(outfit);
  const { center, radius } = new Box3().setFromObject(outfit).getBoundingSphere(new Sphere());
  const view = new PerspectiveCamera(24, 1, 0.1, 100);
  view.position.copy(center).add(new Vector3(0.3, 0.5, 1).normalize().multiplyScalar((radius * 0.82) / Math.sin((24 / 2) * (Math.PI / 180))));
  view.lookAt(center);
  thumbRenderer.render(stage, view);
  target.getContext('2d').drawImage(thumbRenderer.domElement, 0, 0, target.width, target.height);
  disposeOutfit(outfit);
}
