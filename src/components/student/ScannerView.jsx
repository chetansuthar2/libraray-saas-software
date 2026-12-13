import React, { useState, useEffect, useRef, useCallback } from 'react';
import jsQR from 'jsqr';
import { useLibrary } from '../../context/LibraryContext';
import {
  SH,
  fmt,
  getPlan,
  tm,
  makeSeatQrValue,
  getShiftFromTimeSlot,
} from '../../utils/library';
import { QrCode } from '../common/QrCode';
import { CheckIcon, NavIcon } from '../common/Icons';

export function ScannerView() {
  const {
    state,
    currentStudent: s,
    getHour,
    scanQrCheckInOut,
    showToast,
  } = useLibrary();

  const [qrInput, setQrInput] = useState('');
  const [cameraOn, setCameraOn] = useState(false);
  const [scanResult, setScanResult] = useState(null);

  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const rafRef = useRef(null);
  const fileInputRef = useRef(null);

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
    return () => stopCamera();
  }, [stopCamera]);

  const handleDecodedQr = useCallback(
    (rawText) => {
      setQrInput(rawText);
      const res = scanQrCheckInOut(rawText, 'auto');
      setScanResult(res);
    },
    [scanQrCheckInOut]
  );

  const startCamera = async () => {
    if (!navigator.mediaDevices?.getUserMedia) {
      showToast('Camera not supported here. Upload Seat QR image below.');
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
      showToast('Camera permission denied or unavailable. Try Upload QR Image.');
    }
  };

  const handleImageUpload = (e) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const canvas = document.createElement('canvas');
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0);
        const imgData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const decoded = jsQR(imgData.data, imgData.width, imgData.height, {
          inversionAttempts: 'attemptBoth',
        });
        if (!decoded?.data) {
          const msg = 'No valid Seat QR code found in this image';
          setScanResult({ ok: false, message: msg });
          showToast(msg);
          return;
        }
        handleDecodedQr(decoded.data);
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  };

  if (!s) return null;

  const p = getPlan(state.plans, s.plan);
  const sh = SH[getShiftFromTimeSlot(s.timeSlot, p?.shift || 'day')];
  const open = state.att.find((x) => x.sid === s.id && !x.out);
  const isSeatUsed = (q) => state.att.some((x) => !x.out && x.seat === q);
  const firstFreeSeat =
    (open?.seat || (s.seat && state.seats.includes(s.seat) ? s.seat : state.seats.find((q) => !isSeatUsed(q)))) ||
    state.seats[0] ||
    'A1';
  const previewQr = makeSeatQrValue(firstFreeSeat, state.qrSecret);
  const h = getHour();
  const mins = open ? Math.floor((Date.now() - open.in) / 6e4) : 0;
  const recent = state.att
    .filter((x) => x.sid === s.id)
    .sort((a, b) => b.in - a.in)
    .slice(0, 3);
  const shiftLeft =
    h < sh.s
      ? `Starts at ${sh.s}:00`
      : h >= sh.e
      ? 'Shift has ended'
      : `About ${sh.e - h} h left`;

  return (
    <div
      className="cols scn"
      style={{ gridTemplateColumns: '1.1fr 1fr', alignItems: 'start' }}
    >
      <div className="card">
        <div className={`vf ${cameraOn ? 'live' : ''}`}>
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
              ? 'Hold the Seat QR inside the frame to mark Entry / Exit'
              : 'Scan any Seat QR at the desk to mark your Entry or Exit'}
          </p>
        </div>

        <div className="row" style={{ marginBottom: '14px' }}>
          {!cameraOn ? (
            <button type="button" className="b" style={{ flex: 1 }} onClick={startCamera}>
              Start Camera Scan
            </button>
          ) : (
            <button type="button" className="b s" style={{ flex: 1 }} onClick={stopCamera}>
              Stop Camera
            </button>
          )}
          <button
            type="button"
            className="b s"
            style={{ flex: 1 }}
            onClick={() => fileInputRef.current?.click()}
          >
            Upload Seat QR Image
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="image/*"
            style={{ display: 'none' }}
            onChange={handleImageUpload}
          />
        </div>

        {scanResult && (
          <div
            className={`al ${scanResult.ok ? 'gn' : 'rd'}`}
            style={{ marginBottom: '14px' }}
          >
            {scanResult.message}
          </div>
        )}

        <label>
          Or paste Seat QR code
          <input
            id="dc"
            placeholder="e.g. LIBRAONE:SEAT:A1:LIB26"
            value={qrInput}
            onChange={(e) => setQrInput(e.target.value)}
          />
        </label>

        <button
          type="button"
          className="b"
          style={{ width: '100%', marginTop: '14px', height: '46px' }}
          onClick={() => setScanResult(scanQrCheckInOut(qrInput, 'auto'))}
        >
          {open ? 'Scan Seat QR & Check Out (Exit)' : 'Scan Seat QR & Check In (Entry)'}
        </button>

        <div className="codechip" style={{ flexWrap: 'wrap' }}>
          <span>
            Quick fill Seat <b>{firstFreeSeat}</b> QR
          </span>
          <button
            type="button"
            className="b s sm"
            onClick={() => setQrInput(previewQr)}
          >
            Use {firstFreeSeat} QR
          </button>
        </div>
      </div>

      <div style={{ display: 'grid', gap: '14px' }}>
        <div
          className={`stat ${open ? 'gn' : ''}`}
          style={
            open
              ? undefined
              : { background: 'var(--mt)', color: 'var(--tx)' }
          }
        >
          <div className="dot">
            {open ? (
              <CheckIcon />
            ) : (
              <NavIcon name="att" style={{ width: '24px', height: '24px' }} />
            )}
          </div>
          <div>
            <b>{open ? 'You are inside' : 'Not checked in'}</b>
            <span>
              {open
                ? `Seat ${open.seat} · since ${tm(open.in)} · ${Math.floor(
                    mins / 60
                  )}h ${mins % 60}m so far`
                : 'Scan a Seat QR code at your desk to start'}
            </span>
            {open && open.flag && (
              <div
                className="tag am"
                style={{ display: 'inline-block', marginTop: '6px' }}
              >
                {open.flag}
              </div>
            )}
          </div>
        </div>

        <div className="card">
          <div className="kv">
            <span>Plan</span>
            <b className="t">{p?.name}</b>
          </div>
          <div className="kv">
            <span>Time slot</span>
            <b className="t">
              {s.timeSlot || `${sh.n}, ${sh.s}:00 to ${sh.e}:00`}
            </b>
          </div>
          <div className="kv">
            <span>Seat</span>
            <b className="t">{open ? open.seat : s.seat || 'Pick via Seat QR'}</b>
          </div>
          <div className="kv">
            <span>Right now</span>
            <b className="t">{shiftLeft}</b>
          </div>
        </div>

        <div className="card">
          <h2>Recent visits</h2>
          {recent.length > 0 ? (
            recent.map((x, idx) => (
              <div className="li" key={`${x.in}-${idx}`}>
                <div className="g">
                  <b>{fmt(x.in)}</b>
                  <small>Seat {x.seat}</small>
                </div>
                <span>
                  {tm(x.in)} to {x.out ? tm(x.out) : 'now'}
                </span>
              </div>
            ))
          ) : (
            <div className="empty">No visits yet.</div>
          )}
        </div>
      </div>
    </div>
  );
}
