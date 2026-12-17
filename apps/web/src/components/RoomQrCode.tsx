'use client';

import QRCode from 'qrcode';
import { useEffect, useState } from 'react';

interface RoomQrCodeProps {
  url: string;
  size?: number;
}

export function RoomQrCode({ url, size = 132 }: RoomQrCodeProps) {
  const [dataUrl, setDataUrl] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    void QRCode.toDataURL(url, {
      width: size * 2,
      margin: 1,
      color: {
        dark: '#09071a',
        light: '#ffffff',
      },
    })
      .then((generated) => {
        if (!cancelled) {
          setDataUrl(generated);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setDataUrl(null);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [url, size]);

  if (!dataUrl) {
    return (
      <div
        style={{ width: size, height: size }}
        className="flex items-center justify-center rounded-2xl border border-indigo-400/20 bg-[#0d0a24] text-[11px] text-indigo-300/70"
      >
        QR hazırlanıyor
      </div>
    );
  }

  return (
    <div className="inline-flex flex-col items-center gap-1.5 rounded-2xl bg-white p-2.5 shadow-xl shadow-indigo-950/50">
      {/* eslint-disable-next-line @next/next/no-img-element -- QR code is an in-memory data URL, so render it directly without routing it through next/image. */}
      <img
        src={dataUrl}
        alt={`Oda davet QR kodu: ${url}`}
        width={size}
        height={size}
        className="rounded-lg"
      />
      <span className="text-[10px] font-bold tracking-wide text-slate-700">Okut &amp; Katıl</span>
    </div>
  );
}
