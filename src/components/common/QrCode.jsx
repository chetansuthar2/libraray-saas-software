import React, { useEffect, useState } from 'react';
import QRCode from 'qrcode';

export async function downloadQrPng(value, filename = 'library-qr.png') {
  const dataUrl = await QRCode.toDataURL(String(value), {
    width: 512,
    margin: 3,
    errorCorrectionLevel: 'M',
    color: {
      dark: '#0e1b2c',
      light: '#ffffff',
    },
  });
  const link = document.createElement('a');
  link.href = dataUrl;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  link.remove();
}

export function QrCode({ code, value, size = 150, className = '' }) {
  const payload = String(value ?? code ?? '');
  const [src, setSrc] = useState('');

  useEffect(() => {
    let active = true;
    QRCode.toDataURL(payload, {
      width: Math.max(size * 2, 240),
      margin: 2,
      errorCorrectionLevel: 'M',
      color: {
        dark: '#0e1b2c',
        light: '#ffffff',
      },
    })
      .then((url) => {
        if (active) setSrc(url);
      })
      .catch(() => {
        if (active) setSrc('');
      });
    return () => {
      active = false;
    };
  }, [payload, size]);

  return (
    <div
      className={`qr ${className}`.trim()}
      style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        width: `${size}px`,
        height: `${size}px`,
      }}
    >
      {src ? (
        <img
          src={src}
          alt={`QR code for ${payload}`}
          style={{ width: '100%', height: '100%', display: 'block', borderRadius: '6px' }}
        />
      ) : null}
    </div>
  );
}
