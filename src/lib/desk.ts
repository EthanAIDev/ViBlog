import camera from '../assets/desk/camera.webp';
import chip from '../assets/desk/chip.webp';
import crt from '../assets/desk/crt.webp';
import disk from '../assets/desk/disk.webp';
import keys from '../assets/desk/keys.webp';
import rover from '../assets/desk/rover.webp';

export const desk = { camera, chip, crt, disk, keys, rover };
export type ObjectName = keyof typeof desk;

export const projectObjects: Record<string, ObjectName> = {
  p001: 'crt',
  p002: 'disk',
  p003: 'keys',
};
