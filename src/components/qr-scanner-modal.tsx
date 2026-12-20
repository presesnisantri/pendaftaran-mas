import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { AlertCircle, Camera, Loader2, X } from "lucide-react";

interface QrScannerModalProps {
  open: boolean;
  onClose: () => void;
  onDetected: (nis: string) => void;
}

const ENTER_EASE = [0.22, 1, 0.36, 1] as const;

export function QrScannerModal({ open, onClose, onDetected }: QrScannerModalProps) {
  const videoRef = React.useRef<HTMLVideoElement | null>(null);
  const canvasRef = React.useRef<HTMLCanvasElement | null>(null);
  const streamRef = React.useRef<MediaStream | null>(null);
  const rafRef = React.useRef<number | null>(null);
  const handledRef = React.useRef(false);

  const [status, setStatus] = React.useState<"starting" | "scanning" | "error">("starting");
  const [errorMessage, setErrorMessage] = React.useState("");

  const stopCamera = React.useCallback(() => {
    if (rafRef.current !== null) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach((track) => track.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  React.useEffect(() => {
    if (!open) {
      stopCamera();
      return;
    }

    let cancelled = false;
    handledRef.current = false;
    setStatus("starting");
    setErrorMessage("");

    async function start() {
      if (!navigator.mediaDevices?.getUserMedia) {
        if (!cancelled) {
          setStatus("error");
          setErrorMessage(
            "Kamera tidak tersedia di browser ini. Gunakan kolom Input NIS atau pilih daerah secara manual."
          );
        }
        return;
      }

      try {
        const [{ default: jsQR }, stream] = await Promise.all([
          import("jsqr"),
          navigator.mediaDevices.getUserMedia({
            video: { facingMode: { ideal: "environment" } },
            audio: false,
          }),
        ]);

        if (cancelled) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        streamRef.current = stream;
        const video = videoRef.current;
        if (!video) {
          stopCamera();
          return;
        }

        video.srcObject = stream;
        video.setAttribute("playsinline", "true");
        await video.play();
        setStatus("scanning");

        const scanFrame = () => {
          if (cancelled || handledRef.current) return;
          const vid = videoRef.current;
          const canvas = canvasRef.current;
          if (!vid || !canvas || vid.readyState < 2) {
            rafRef.current = requestAnimationFrame(scanFrame);
            return;
          }

          const w = vid.videoWidth;
          const h = vid.videoHeight;
          if (w > 0 && h > 0) {
            canvas.width = w;
            canvas.height = h;
            const ctx = canvas.getContext("2d", { willReadFrequently: true });
            if (ctx) {
              ctx.drawImage(vid, 0, 0, w, h);
              const imageData = ctx.getImageData(0, 0, w, h);
              const code = jsQR(imageData.data, imageData.width, imageData.height, {
                inversionAttempts: "dontInvert",
              });
              const value = code?.data?.trim();
              if (value) {
                handledRef.current = true;
                stopCamera();
                onDetected(value);
                return;
              }
            }
          }

          rafRef.current = requestAnimationFrame(scanFrame);
        };

        rafRef.current = requestAnimationFrame(scanFrame);
      } catch (err) {
        if (cancelled) return;
        stopCamera();
        setStatus("error");
        const name = err instanceof Error ? err.name : "";
        if (name === "NotAllowedError" || name === "PermissionDeniedError") {
          setErrorMessage(
            "Izin kamera ditolak. Izinkan akses kamera di browser atau gunakan kolom Input NIS."
          );
        } else {
          setErrorMessage(
            "Tidak dapat membuka kamera. Gunakan kolom Input NIS atau pilih daerah secara manual."
          );
        }
      }
    }

    void start();

    return () => {
      cancelled = true;
      stopCamera();
    };
  }, [open, onDetected, stopCamera]);

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-[100] flex items-end justify-center sm:items-center sm:p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Scan QR KTS"
        >
          <motion.button
            type="button"
            aria-label="Tutup scanner QR"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2, ease: ENTER_EASE }}
            onClick={onClose}
            className="fixed inset-0 bg-black/55"
          />

          <motion.section
            initial={{ opacity: 0, y: 24 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: 20 }}
            transition={{ duration: 0.24, ease: ENTER_EASE }}
            className="relative z-10 flex w-full max-w-[440px] flex-col gap-4 rounded-t-[20px] bg-white p-4 pb-[max(1.25rem,env(safe-area-inset-bottom))] shadow-xl sm:rounded-[20px] dark:bg-[#141414] dark:shadow-[0_0_0_1px_rgba(255,255,255,0.10)]"
          >
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-full bg-[#E3F1E8] text-[#15803D] dark:bg-[#122D1E] dark:text-[#4ADE80]">
                  <Camera className="h-4.5 w-4.5" aria-hidden="true" />
                </div>
                <div>
                  <h2 className="text-[16px] font-semibold text-black dark:text-[#F5F5F5]">
                    Scan QR KTS
                  </h2>
                  <p className="text-[12px] text-[#6B6B70] dark:text-[#A1A1AA]">
                    Arahkan kamera ke kode QR pada Kartu Tanda Santri
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup"
                className="inline-flex h-10 w-10 items-center justify-center rounded-full bg-[#F2F2F7] text-[#1C1C1E] transition-colors hover:bg-[#E5E5EA] dark:bg-[#262626] dark:text-[#F5F5F5] dark:hover:bg-[#333333]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>

            <div className="relative aspect-square w-full overflow-hidden rounded-[14px] bg-black">
              <video
                ref={videoRef}
                muted
                playsInline
                className="h-full w-full object-cover"
              />
              <canvas ref={canvasRef} className="hidden" aria-hidden="true" />

              {status === "scanning" && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 flex items-center justify-center"
                >
                  <div className="h-56 w-56 rounded-[18px] border-2 border-[#4ADE80] shadow-[0_0_0_9999px_rgba(0,0,0,0.42)]" />
                </div>
              )}

              {status === "starting" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-black/75 text-white">
                  <Loader2 className="h-6 w-6 animate-spin text-[#4ADE80]" aria-hidden="true" />
                  <span className="text-[13px] font-medium">Membuka kamera...</span>
                </div>
              )}

              {status === "error" && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-[#141414] px-6 text-center text-white">
                  <AlertCircle className="h-7 w-7 text-red-400" aria-hidden="true" />
                  <p className="text-[13px] leading-relaxed text-[#E5E5EA]">{errorMessage}</p>
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={onClose}
              className="h-11 min-h-[44px] w-full rounded-[12px] bg-[#F2F2F7] text-[15px] font-semibold text-[#1C1C1E] transition-colors hover:bg-[#E5E5EA] dark:bg-[#262626] dark:text-[#F5F5F5] dark:hover:bg-[#333333]"
            >
              Tutup
            </button>
          </motion.section>
        </div>
      )}
    </AnimatePresence>
  );
}
