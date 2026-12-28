// src/components/CameraView.jsx
import { useEffect, useRef, useState } from 'react';
import { Download, Maximize2, Minimize2, RefreshCw, ScanSearch, Upload, VideoOff } from 'lucide-react';
import { createPlantFrameSvg } from '../mock/plantImages';
import { getDiseaseInfo } from '../utils/formatters';
import { api, USE_MOCK } from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useToast } from '../context/ToastContext';

export function CameraView({ detection, plant = 'chili' }) {
  const { canControl } = useAuth();
  const { addToast } = useToast();
  const canvasRef = useRef(null);
  const fileInputRef = useRef(null);

  const [fullscreen, setFullscreen] = useState(false);
  const [streamError, setStreamError] = useState(false);
  const [streamKey, setStreamKey] = useState(0);
  const [cameraList, setCameraList] = useState(['0']);
  const [selectedSource, setSelectedSource] = useState('0');
  const [scanning, setScanning] = useState(false);
  const [detecting, setDetecting] = useState(false);
  const [aiResult, setAiResult] = useState(null);

  const imageSrc = detection?.imageUrl || createPlantFrameSvg(plant, detection?.label);
  const videoFeedUrl = `${api.getVideoFeedUrl()}?k=${streamKey}`;

  useEffect(() => {
    if (USE_MOCK) return;
    api
      .getCameraList()
      .then((list) => {
        if (list.length > 0) {
          setCameraList(list);
          setSelectedSource(list[0]);
        }
      })
      .catch(() => {});
  }, []);

  useEffect(() => {
    if (!USE_MOCK) return;
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      canvas.width = 640;
      canvas.height = 360;
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

      if (detection && Array.isArray(detection.bbox) && detection.bbox.length === 4) {
        const [x1, y1, x2, y2] = detection.bbox;
        const bx = x1 * canvas.width;
        const by = y1 * canvas.height;
        const bw = (x2 - x1) * canvas.width;
        const bh = (y2 - y1) * canvas.height;

        const info = getDiseaseInfo(detection.label);
        const pct = Math.round((detection.confidence || 0) * 100);
        const labelText = `${info.name} ${pct}%`;

        ctx.strokeStyle = info.color;
        ctx.lineWidth = 3;
        ctx.strokeRect(bx, by, bw, bh);

        ctx.font = 'bold 14px Inter, sans-serif';
        const textWidth = ctx.measureText(labelText).width;
        const tagY = by > 28 ? by - 24 : by;

        ctx.fillStyle = info.color;
        ctx.fillRect(bx, tagY, textWidth + 14, 24);

        ctx.fillStyle = '#ffffff';
        ctx.fillText(labelText, bx + 7, tagY + 17);
      }
    };
    img.src = imageSrc;
  }, [imageSrc, detection]);

  const handleScanCameras = async () => {
    setScanning(true);
    try {
      const list = await api.getCameraList();
      setCameraList(list.length > 0 ? list : ['0']);
      addToast({ title: 'Đã quét Camera', message: `Tìm thấy ${list.length} cổng USB.`, level: 'info' });
    } catch (err) {
      addToast({ title: 'Lỗi quét Camera', message: err.message, level: 'danger' });
    } finally {
      setScanning(false);
    }
  };

  const handleChangeSource = async (src) => {
    const target = String(src).trim();
    if (!target) return;
    try {
      await api.setCameraSource(target);
      setSelectedSource(target);
      setStreamError(false);
      setStreamKey((k) => k + 1);
      addToast({ title: 'Đã đổi nguồn Camera', message: `Camera ${target}`, level: 'success' });
    } catch (err) {
      addToast({ title: 'Lỗi đổi nguồn Camera', message: err.message, level: 'danger' });
    }
  };

  const handleDetectFromCamera = async () => {
    setDetecting(true);
    try {
      const res = await api.detectFromCamera();
      const r = res?.result || res;
      if (r) {
        setAiResult(r);
        addToast({
          title: `AI phát hiện: ${r.label || 'Hoàn tất'}`,
          message: `${Math.round((r.confidence || 0) * 100)}% • ${r.action_taken || ''}`,
          level: r.severity_level >= 2 ? 'danger' : 'info',
        });
      }
    } catch (err) {
      addToast({ title: 'Lỗi nhận diện AI', message: err.response?.data?.detail || err.message, level: 'danger' });
    } finally {
      setDetecting(false);
    }
  };

  const handleUploadDetect = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setDetecting(true);
    try {
      const res = await api.detectUploadedImage(file);
      const r = res?.result || res;
      if (r) {
        setAiResult(r);
        addToast({
          title: `Kết quả ảnh tải lên: ${r.label || 'Bình thường'}`,
          message: `Tin cậy ${Math.round((r.confidence || 0) * 100)}%`,
          level: 'info',
        });
      }
    } catch (err) {
      addToast({ title: 'Lỗi phân tích ảnh', message: err.response?.data?.detail || err.message, level: 'danger' });
    } finally {
      setDetecting(false);
      e.target.value = '';
    }
  };

  const handleSnapshot = async () => {
    if (USE_MOCK) {
      const canvas = canvasRef.current;
      if (!canvas) return;
      const link = document.createElement('a');
      link.download = `agrismart-cam-${Date.now()}.png`;
      link.href = canvas.toDataURL('image/png');
      link.click();
      return;
    }

    try {
      const res = await fetch(api.getCameraSnapshotUrl());
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.download = `agrismart-snapshot-${Date.now()}.jpg`;
      link.href = url;
      link.click();
      URL.revokeObjectURL(url);
    } catch {
      window.open(api.getCameraSnapshotUrl(), '_blank');
    }
  };

  const liveCounts = aiResult?.counts || detection?.counts || {};
  const healthyLeafCount = liveCounts.healthy_leaf ?? liveCounts.by_label?.lacayotkhoe ?? liveCounts.healthy ?? 0;
  const redChiliCount = liveCounts.red_chili ?? liveCounts.by_label?.['Red Chili'] ?? 0;
  const greenChiliCount = liveCounts.green_chili ?? liveCounts.by_label?.['Green Chilli'] ?? 0;
  const pestCount = liveCounts.pest ?? 0;
  const diseaseCount = liveCounts.disease ?? liveCounts.by_label?.laotbenh ?? 0;

  return (
    <>
      <div className="rounded-3xl border border-slate-200/80 bg-white/85 p-5 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-slate-900/75">
        <div className="mb-3.5 flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2.5">
            <span className="inline-flex items-center gap-1.5 rounded-full bg-red-50 px-2.5 py-1 text-[11px] font-bold text-red-600 dark:bg-red-950/50 dark:text-red-400">
              <span className="h-2 w-2 rounded-full bg-red-500 animate-pulse" />
              LIVE
            </span>
            <div>
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Camera Giám Sát Trực Tiếp
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                YOLOv11n (best (6).pt) • Vườn Cây Ớt
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-1.5">
            {!USE_MOCK && canControl && (
              <>
                <select
                  value={selectedSource}
                  onChange={(e) => handleChangeSource(e.target.value)}
                  aria-label="Chọn nguồn Camera"
                  className="rounded-lg border border-slate-200 bg-white px-2.5 py-1.5 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-white"
                >
                  {cameraList.map((cam) => (
                    <option key={cam} value={cam}>
                      {cam === '0' ? 'Camera 0 (Mặc định)' : `Camera ${cam}`}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  onClick={handleScanCameras}
                  disabled={scanning}
                  title="Quét lại cổng USB Camera"
                  aria-label="Quét camera USB"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <RefreshCw className={`h-3.5 w-3.5 ${scanning ? 'animate-spin' : ''}`} />
                </button>
              </>
            )}

            {canControl && (
              <>
                <button
                  type="button"
                  onClick={handleDetectFromCamera}
                  disabled={detecting}
                  title="Quét nhận diện AI ngay"
                  className="inline-flex items-center gap-1 rounded-lg bg-agri-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-agri-700 disabled:opacity-50"
                >
                  <ScanSearch className={`h-3.5 w-3.5 ${detecting ? 'animate-spin' : ''}`} />
                  <span>{detecting ? 'Đang quét...' : 'Quét AI'}</span>
                </button>

                <input
                  ref={fileInputRef}
                  type="file"
                  accept="image/*"
                  onChange={handleUploadDetect}
                  className="hidden"
                />
                <button
                  type="button"
                  onClick={() => fileInputRef.current?.click()}
                  disabled={detecting}
                  title="Tải ảnh lên nhận diện AI"
                  aria-label="Tải ảnh nhận diện"
                  className="rounded-lg border border-slate-200 p-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-50 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
                >
                  <Upload className="h-3.5 w-3.5" />
                </button>
              </>
            )}

            <button
              type="button"
              onClick={handleSnapshot}
              aria-label="Chụp ảnh camera"
              title="Chụp ảnh lưu về máy"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Download className="h-3.5 w-3.5" />
            </button>
            <button
              type="button"
              onClick={() => setFullscreen(true)}
              aria-label="Phóng to toàn màn hình"
              title="Phóng to"
              className="rounded-lg border border-slate-200 p-1.5 text-slate-500 hover:bg-slate-100 dark:border-slate-700 dark:text-slate-300 dark:hover:bg-slate-800"
            >
              <Maximize2 className="h-3.5 w-3.5" />
            </button>
          </div>
        </div>

        <div className="relative overflow-hidden rounded-xl bg-slate-950">
          {USE_MOCK ? (
            <canvas
              ref={canvasRef}
              className="h-auto w-full object-cover"
              aria-label="Khung hình camera nhận diện bệnh cây"
            />
          ) : streamError ? (
            <div className="flex aspect-video flex-col items-center justify-center gap-2 p-6 text-center text-slate-400">
              <VideoOff className="h-8 w-8 text-slate-500" />
              <p className="text-xs">Không kết nối được luồng video từ Backend (/api/video_feed).</p>
              <button
                type="button"
                onClick={() => {
                  setStreamError(false);
                  setStreamKey((k) => k + 1);
                }}
                className="rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-700"
              >
                Thử kết nối lại
              </button>
            </div>
          ) : (
            <img
              src={videoFeedUrl}
              alt="Camera Giám Sát Trực Tiếp"
              onError={() => setStreamError(true)}
              className="aspect-video w-full object-cover"
            />
          )}
        </div>

        {/* Ghi chú 5 màu khung dạng pill hiện đại */}
        <div className="mt-3.5 flex flex-wrap items-center gap-2 text-xs">
          <div className="inline-flex items-center gap-2 rounded-full border border-green-200 bg-green-50/70 px-3 py-1 dark:border-green-900/50 dark:bg-green-950/30">
            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm border-2 border-[#22c55e]" />
            <span className="text-slate-700 dark:text-slate-200">
              <strong>Khung xanh lá:</strong> Lá ớt khỏe ({healthyLeafCount})
            </span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-orange-200 bg-orange-50/70 px-3 py-1 dark:border-orange-900/50 dark:bg-orange-950/30">
            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm border-2 border-[#f97316]" />
            <span className="text-slate-700 dark:text-slate-200">
              <strong>Khung cam:</strong> Quả ớt đỏ ({redChiliCount})
            </span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-cyan-200 bg-cyan-50/70 px-3 py-1 dark:border-cyan-900/50 dark:bg-cyan-950/30">
            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm border-2 border-[#06b6d4]" />
            <span className="text-slate-700 dark:text-slate-200">
              <strong>Khung xanh ngọc:</strong> Quả ớt xanh ({greenChiliCount})
            </span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-amber-200 bg-amber-50/70 px-3 py-1 dark:border-amber-900/50 dark:bg-amber-950/30">
            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm border-2 border-[#eab308]" />
            <span className="text-slate-700 dark:text-slate-200">
              <strong>Khung vàng:</strong> Sâu bọ / Bọ rùa ({pestCount})
            </span>
          </div>
          <div className="inline-flex items-center gap-2 rounded-full border border-red-200 bg-red-50/70 px-3 py-1 dark:border-red-900/50 dark:bg-red-950/30">
            <span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm border-2 border-[#ef4444]" />
            <span className="text-slate-700 dark:text-slate-200">
              <strong>Khung đỏ:</strong> Lá ớt bị bệnh ({diseaseCount})
            </span>
          </div>
        </div>
      </div>

      {fullscreen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/85 p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Xem camera toàn màn hình"
        >
          <div className="relative w-full max-w-4xl rounded-2xl bg-slate-900 p-4 shadow-2xl">
            <div className="mb-3 flex items-center justify-between text-white">
              <span className="font-semibold">Camera Giám Sát Trực Tiếp - Toàn màn hình</span>
              <button
                type="button"
                onClick={() => setFullscreen(false)}
                aria-label="Đóng toàn màn hình"
                className="rounded-lg bg-slate-800 p-2 hover:bg-slate-700"
              >
                <Minimize2 className="h-4 w-4" />
              </button>
            </div>
            <img
              src={USE_MOCK ? canvasRef.current?.toDataURL('image/png') || imageSrc : videoFeedUrl}
              alt="Camera toàn màn hình"
              className="w-full rounded-xl"
            />
          </div>
        </div>
      )}
    </>
  );
}
