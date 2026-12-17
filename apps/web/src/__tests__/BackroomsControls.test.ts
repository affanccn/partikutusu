import { describe, expect, it } from 'vitest';
import { detectBackroomsControlMode } from '../app/backrooms/backroomsControls';

describe('Backrooms PC / Mobil kontrol algılaması', () => {
  it('standart masaüstü bilgisayarı PC olarak algılar', () => {
    expect(
      detectBackroomsControlMode({
        coarsePointer: false,
        finePointer: true,
        canHover: true,
        uaMobile: false,
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        platform: 'Win32',
        maxTouchPoints: 0,
      }),
    ).toBe('pc');
  });

  it('dokunmatik ekranlı Windows laptopu (maxTouchPoints > 0, fare/touchpad birincil) PC olarak algılar', () => {
    expect(
      detectBackroomsControlMode({
        coarsePointer: false,
        finePointer: true,
        canHover: true,
        uaMobile: false,
        userAgent:
          'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        platform: 'Win32',
        maxTouchPoints: 10,
      }),
    ).toBe('pc');
  });

  it('Android telefonu Mobil (joystick) olarak algılar', () => {
    expect(
      detectBackroomsControlMode({
        coarsePointer: true,
        finePointer: false,
        canHover: false,
        uaMobile: true,
        userAgent:
          'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/131.0.0.0 Mobile Safari/537.36',
        platform: 'Linux armv8l',
        maxTouchPoints: 5,
      }),
    ).toBe('mobile');
  });

  it('iPhone cihazını Mobil (joystick) olarak algılar', () => {
    expect(
      detectBackroomsControlMode({
        coarsePointer: true,
        finePointer: false,
        canHover: false,
        uaMobile: undefined,
        userAgent:
          'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 Mobile/15E148 Safari/604.1',
        platform: 'iPhone',
        maxTouchPoints: 5,
      }),
    ).toBe('mobile');
  });

  it('iPadOS (MacIntel masaüstü UA gönderen tablet) cihazını Mobil (joystick) olarak algılar', () => {
    expect(
      detectBackroomsControlMode({
        coarsePointer: true,
        finePointer: false,
        canHover: false,
        uaMobile: undefined,
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
        platform: 'MacIntel',
        maxTouchPoints: 5,
      }),
    ).toBe('mobile');
  });

  it('masaüstü sitesi açık Android tableti (coarse + hover yok) Mobil olarak algılar', () => {
    expect(
      detectBackroomsControlMode({
        coarsePointer: true,
        finePointer: false,
        canHover: false,
        uaMobile: false,
        userAgent:
          'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 Chrome/131.0.0.0 Safari/537.36',
        platform: 'Linux x86_64',
        maxTouchPoints: 10,
      }),
    ).toBe('mobile');
  });

  it('fare/trackpad takılı tableti (fine + hover) PC olarak algılar', () => {
    expect(
      detectBackroomsControlMode({
        coarsePointer: false,
        finePointer: true,
        canHover: true,
        uaMobile: false,
        userAgent:
          'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/18.0 Safari/605.1.15',
        platform: 'MacIntel',
        maxTouchPoints: 5,
      }),
    ).toBe('pc');
  });
});
