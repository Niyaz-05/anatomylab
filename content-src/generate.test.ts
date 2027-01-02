import { describe, expect, it } from 'vitest';
import { createNodeTable } from '../src/domain/hierarchy/nodeTable';
import { validateHierarchy } from '../src/domain/hierarchy/validate';
import { readNodeContents } from './files';
import { generateSkeletal, generateSystems } from './generate';

const systems = generateSystems();
const skeletal = generateSkeletal(readNodeContents());
const nodes = [...systems.nodes, ...skeletal.nodes];
const table = createNodeTable(nodes);
const count = (kind: string): number => skeletal.nodes.filter((node) => node.kind === kind).length;
const names = (ids: readonly { name: string }[]): string[] => ids.map((node) => node.name);

describe('generated skeletal hierarchy', () => {
  it('passes every structural rule', () => {
    expect(validateHierarchy(nodes)).toEqual([]);
  });

  it('contains every bone of the adult skeleton, left and right', () => {
    // 206 bones; each hip bone is modelled as ilium, ischium and pubis (+4).
    expect(count('bone')).toBe(210);
    expect(count('tooth')).toBe(32);
    expect(count('feature')).toBe(453);
    // The costal cartilages of the first ten ribs, on each side (our design, D-27).
    expect(count('cartilage')).toBe(20);
    expect(count('group')).toBe(249);
  });

  it('counts the classic regions correctly', () => {
    const bonesUnder = (id: string): number =>
      table.descendants(id).filter((node) => node.kind === 'bone').length;
    expect(bonesUnder('group.bones-of-cranium')).toBe(22);
    expect(bonesUnder('group.vertebral-column')).toBe(26);
    expect(bonesUnder('group.bones-of-thorax')).toBe(25);
    expect(bonesUnder('group.axial-skeleton')).toBe(80);
    expect(bonesUnder('group.bones-of-upper-limb.left')).toBe(32);
    expect(bonesUnder('group.bones-of-lower-limb.right')).toBe(33);
    expect(bonesUnder('group.carpal-bones.left')).toBe(8);
    expect(bonesUnder('group.tarsal-bones.right')).toBe(7);
    expect(bonesUnder('group.phalanges-of-hand.left')).toBe(14);
  });

  it('lists eleven system roots and twelve system bar buttons', () => {
    expect(table.roots).toHaveLength(11);
    expect(table.roots[0]?.id).toBe('system.skeletal');
    const available = table.roots.filter((root) => root.status === 'available');
    expect(available.map((root) => root.id)).toEqual([
      'system.skeletal',
      'system.muscular',
      'system.cardiovascular',
      'system.nervous',
    ]);
    expect(systems.systemBar).toHaveLength(12);
    for (const entry of systems.systemBar) expect(table.has(entry.systemId)).toBe(true);
  });

  it('wraps a bone that has feature rows in a group of the same name', () => {
    // INT-063: the Atlas group holds an "Atlas" bone row and named feature rows.
    const atlas = table.require('group.atlas');
    expect(atlas.kind).toBe('group');
    expect(names(table.children('group.atlas'))).toEqual([
      'Atlas',
      'Facet for Dens',
      'Superior Articular Surface of Atlas',
      'Inferior Articular Surface of Atlas',
    ]);
    expect(table.require('bone.atlas').parentId).toBe('group.atlas');
  });

  it('keeps bones without feature rows as single rows', () => {
    for (const id of ['bone.frontal-bone', 'bone.sternum', 'bone.coccyx', 'bone.hyoid-bone']) {
      expect(table.parent(id)?.kind).toBe('group');
      expect(table.has(id.replace('bone.', 'group.'))).toBe(false);
    }
    expect(table.require('bone.ischium.left').parentId).toBe('group.hip-bone.left');
    expect(table.has('group.ischium.left')).toBe(false);
  });

  it('builds the rib groups recorded in the research (INT-077)', () => {
    expect(names(table.children('group.ribs.left'))).toEqual([
      'True Ribs (Left)',
      'False Ribs (Left)',
      'Floating Ribs (Left)',
    ]);
    expect(names(table.children('group.rib-1.left'))).toEqual([
      'First Rib (Left)',
      'Articular Facet of Head of First Rib (Left)',
      'Articular Facet of Tubercle of First Rib (Left)',
    ]);
    expect(table.children('group.rib-12.right')).toHaveLength(2);
    expect(table.require('bone.rib-1.left').latinName).toBe('Costa prima');
  });

  it('reproduces the observed breadcrumb paths', () => {
    const labels = (id: string): string[] =>
      table.path(id).map((node) => node.shortName ?? node.name);
    // INT-019
    expect(labels('bone.frontal-bone')).toEqual([
      'Skeletal System',
      'Axial',
      'Head',
      'Cranium',
      'Neurocranium',
      'Frontal Bone',
    ]);
    // INT-074
    expect(labels('bone.sternum')).toEqual(['Skeletal System', 'Axial', 'Thorax', 'Sternum']);
    // Research screenshot 12_02: a region carries no side, a bone and the group
    // around it carry theirs.
    expect(labels('bone.femur.left').slice(1)).toEqual([
      'Appendicular',
      'Lower Limb',
      'Free Part of Lower Limb',
      'Thigh & Leg',
      'Femur (Left)',
      'Femur (Left)',
    ]);
    // Research screenshot 09_02
    expect(labels('group.carpal-bones.left').slice(2)).toEqual([
      'Upper Limb',
      'Free Part of Upper Limb',
      'Hand',
      'Carpals',
    ]);
    // Research screenshot 11_04
    expect(labels('group.hip-bone.right').slice(2)).toEqual(['Lower Limb', 'Hip']);
    // Interface Discovery Findings: a bone inside a group of its own name appears twice.
    expect(labels('bone.occipital-bone').slice(-2)).toEqual(['Occipital Bone', 'Occipital Bone']);
    // Not observed: a region without a label of its own drops only its side.
    expect(labels('group.ribs.left').at(-1)).toBe('Ribs');
  });

  it('uses the observed naming patterns for limb bones and facets', () => {
    expect(table.require('bone.scaphoid-bone.left').name).toBe('Scaphoid Bone (Left)');
    expect(table.require('bone.talus.right').name).toBe('Talus (Right)');
    expect(table.require('bone.proximal-phalanx-of-thumb.left').name).toBe(
      'Proximal Phalanx of Thumb (Left)',
    );
    expect(table.require('feature.tibia.fibular-articular-facet.left').name).toBe(
      'Fibular Articular Facet (Left)',
    );
    expect(table.require('feature.navicular-bone.cuboid-articular-facet.left').name).toBe(
      'Cuboid Articular Facet of Navicular (Left)',
    );
    expect(table.require('feature.calcaneus.cuboid-articular-surface.right').name).toBe(
      'Cuboid Articular Surface of Calcaneus (Right)',
    );
  });

  it('resolves articulations to nodes on the correct side', () => {
    expect(table.require('feature.femur.head.left').relations?.articulatesWith).toEqual([
      'bone.ilium.left',
      'bone.ischium.left',
      'bone.pubis.left',
    ]);
    // A midline bone meets both members of a pair.
    expect(table.require('feature.sacrum.auricular-surface').relations?.articulatesWith).toEqual([
      'bone.ilium.left',
      'bone.ilium.right',
    ]);
    expect(table.require('bone.clavicle.right').relations?.articulatesWith).toEqual([
      'bone.sternum',
      'bone.scapula.right',
    ]);
  });

  it('gives every structure the mesh named after it, and groups none', () => {
    for (const node of skeletal.nodes) {
      if (
        node.kind === 'bone' ||
        node.kind === 'tooth' ||
        node.kind === 'cartilage' ||
        node.kind === 'feature'
      ) {
        expect(node.meshIds).toEqual([node.id]);
      } else {
        expect(node.meshIds).toEqual([]);
      }
    }
    // Selecting a wrapper group selects the bone and its facets.
    expect(table.meshIds('group.atlas')).toHaveLength(4);
    expect(table.nodeForMesh('bone.femur.left')?.name).toBe('Femur (Left)');
  });

  it('mirrors every left node on the right', () => {
    const left = skeletal.nodes.filter((node) => node.side === 'L');
    const right = skeletal.nodes.filter((node) => node.side === 'R');
    expect(left.length).toBe(right.length);
    for (const node of left) {
      const twin = table.twin(node.id);
      expect(twin?.name).toBe(node.name.replace('(Left)', '(Right)'));
      expect(twin?.latinName).toBe(node.latinName);
    }
  });

  it('creates region nodes from the sample content on both sides', () => {
    expect(table.require('part.femur.head.left').parentId).toBe('bone.femur.left');
    expect(table.require('landmark.humerus.capitulum.right').sample).toBe(true);
    expect(table.require('part.sternum.manubrium').side).toBe('none');
    // The patella has surfaces and landmarks but no parts (INT-149).
    expect(table.children('bone.patella.left').map((node) => node.kind)).not.toContain('part');
  });
});
