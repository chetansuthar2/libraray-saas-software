import React, { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import { useLibrary } from '../../context/LibraryContext';
import {
  SH,
  getPlan,
  getShiftFromTimeSlot,
  makeSeatQrValue,
  tm,
} from '../../utils/library';
import { QrCode } from '../common/QrCode';
import { CheckIcon, NavIcon } from '../common/Icons';

export function ScannerView() {
  const {
    state,
    currentStudent: s,
    scanQrCheckInOut,
    showToast,
  } = useLibrary();

  const [cameraOn, setCameraOn] = useState(false);
  const [scanResult, setScanResult] = useState(null);
  const [popupData, setPopupData] = useState(null);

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
      const res = scanQrCheckInOut(rawText, 'auto');
      setScanResult(res);
      if (res?.ok) {
        setPopupData(res);
      }
    },
    [scanQrCheckInOut]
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
      setScanResult(null);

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

  const plan = getPlan(state.plans, s.plan);
  const sh = SH[getShiftFromTimeSlot(s.timeSlot, plan?.shift || 'full')];
  const planTime = s.timeSlot || `${sh.n} (${sh.s}:00 – ${sh.e}:00)`;
  const open = state.att.find((x) => x.sid === s.id && !x.out);
  const previewQr = makeSeatQrValue(
    open?.seat || s.seat || state.seats[0] || 'A1',
    state.qrSecret
  );

  return (
    <>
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

        {scanResult && !scanResult.ok && (
          <div className="al rd" style={{ marginBottom: '14px' }}>
            {scanResult.message}
          </div>
        )}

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

      {popupData && (
        <div
          id="md"
          onClick={(e) => {
            if (e.target.id === 'md') setPopupData(null);
          }}
        >
          <div className="mb scan-pop">
            <div className="scan-pop-top">
              <div className="scan-pop-ic">
                <CheckIcon />
              </div>
              <h2>
                {popupData.action === 'out' ? 'Exit Saved' : 'Entry Saved'}
              </h2>
              <p>
                {popupData.action === 'out'
                  ? 'Your study hall check-out has been recorded'
                  : 'Your study hall check-in has been recorded'}
              </p>
            </div>

            <div className="scan-pop-seat">
              <span>Seat Number</span>
              <b>{popupData.seat}</b>
            </div>

            <div className="scan-pop-details">
              <div className="kv">
                <span>Student Name</span>
                <b className="t">{s.name}</b>
              </div>
              <div className="kv">
                <span>Plan</span>
                <b className="t">{plan?.name || '-'}</b>
              </div>
              <div className="kv">
                <span>Plan Time</span>
                <b className="t">{planTime}</b>
              </div>
              <div className="kv">
                <span>{popupData.action === 'out' ? 'Exit Time' : 'Entry Time'}</span>
                <b className="t">{tm(popupData.timestamp || Date.now())}</b>
              </div>
            </div>

            <button
              type="button"
              className="b"
              style={{ width: '100%', height: '44px' }}
              onClick={() => setPopupData(null)}
            >
              Done
            </button>
          </div>
        </div>
      )}
    </>
  );
}
