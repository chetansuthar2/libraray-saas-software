import React, { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import { useLibrary } from '../../context/LibraryContext';
import {
  makeSeatQrUrl,
  tm,
} from '../../utils/library';
import { QrCode } from '../common/QrCode';
import { NavIcon } from '../common/Icons';

export function ScannerView() {
  const {
    state,
    activeTenant,
    currentStudent: s,
    setPendingQr,
    setQrResultPopup,
    showToast,
  } = useLibrary();

  const [cameraOn, setCameraOn] = useState(false);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);

  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((t) => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
    setCameraOn(false);
  }, []);

  useEffect(() => {
    try {
      if (sessionStorage.getItem('lib_autostart_scan') === '1') {
        sessionStorage.removeItem('lib_autostart_scan');
        startCamera();
      }
    } catch {
      // ignore storage errors
    }
    return () => stopCamera();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [stopCamera]);

  const handleDecodedQr = useCallback(
    (rawText) => {
      setQrResultPopup(null);
      setPendingQr(rawText);
    },
    [setPendingQr, setQrResultPopup]
  );

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Camera is not supported in this browser.');
      return;
    }
    try {
      const stream = await navigator.mediaDevices.getUserMedia({
        video: { facingMode: 'environment' },
        audio: false,
      });
      streamRef.current = stream;
      setCameraOn(true);

      requestAnimationFrame(() => {
        if (!videoRef.current) return;
        videoRef.current.srcObject = stream;
        videoRef.current.play().catch(() => {});

        const scanFrame = () => {
          const video = videoRef.current;
          const canvas = canvasRef.current;
          if (!video || !canvas || !streamRef.current) return;

          if (video.readyState === video.HAVE_ENOUGH_DATA && video.videoWidth > 0) {
            canvas.width = video.videoWidth;
            canvas.height = video.videoHeight;
            const ctx = canvas.getContext('2d', { willReadFrequently: true });
            ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
            const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
              inversionAttempts: 'dontInvert',
            });
            if (decoded?.data) {
              stopCamera();
              handleDecodedQr(decoded.data);
              return;
            }
          }
          rafRef.current = requestAnimationFrame(scanFrame);
        };
        rafRef.current = requestAnimationFrame(scanFrame);
      });
    } catch {
      stopCamera();
      showToast('Camera permission denied or camera not available.');
    }
  };

  if (!s) return null;

  const open = state.att.find((x) => x.sid === s.id && !x.out);
  const previewQr = makeSeatQrUrl(
    open?.seat || s.seat || state.seats[0] || 'A1',
    state.qrSecret,
    activeTenant?.id
  );

  return (
    <div className="card scn-card">
      <div className="card-head" style={{ marginBottom: '16px' }}>
        <div>
          <h2>Camera QR Scanner</h2>
          <div className="att-sub">
            Point your camera at the Seat QR code to mark entry or exit
          </div>
        </div>
        <span className={`tag ${open ? 'gn' : 'am'}`}>
          {open ? `Inside · Seat ${open.seat} (${tm(open.in)})` : 'Not checked in'}
        </span>
      </div>

      <div className={`vf vf-lg ${cameraOn ? 'live' : ''}`}>
        {cameraOn && (
          <video
            ref={videoRef}
            playsInline
            muted
            className="vf-video"
          />
        )}
        <canvas ref={canvasRef} style={{ display: 'none' }} />
        <div className="fr">
          <i />
          <i />
          <i />
          <i />
          {!cameraOn && <QrCode value={previewQr} size={144} />}
          <div className="ln2" />
        </div>
        <p>
          {cameraOn
            ? 'Align the Seat QR code inside the frame'
            : 'Camera is off — click below to start scanning'}
        </p>
      </div>

      {!cameraOn ? (
        <button
          type="button"
          className="b scn-btn"
          onClick={startCamera}
        >
          <NavIcon name="scan" />
          <span>Start Camera Scan</span>
        </button>
      ) : (
        <button
          type="button"
          className="b s scn-btn"
          onClick={stopCamera}
        >
          <span>Stop Camera</span>
        </button>
      )}
    </div>
  );
}
