import * as React from "react";
import { AnimatePresence, motion } from "motion/react";
import { X } from "lucide-react";
import { buildWaUrl, type WaContact } from "@/lib/api";

const WA_EASE = [0.22, 1, 0.36, 1] as const;

interface FloatingWaButtonProps {
  aktif: boolean;
  contacts: WaContact[];
  defaultPesan?: string;
  aboveStickyBar?: boolean;
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="currentColor"
      className={className}
      aria-hidden="true"
    >
      <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z" />
    </svg>
  );
}

function formatDisplayPhone(nomor: string): string {
  if (nomor.startsWith("62")) return `0${nomor.slice(2)}`;
  return nomor;
}

export function FloatingWaButton({
  aktif,
  contacts,
  defaultPesan,
  aboveStickyBar = false,
}: FloatingWaButtonProps) {
  const [open, setOpen] = React.useState(false);

  const validContacts = React.useMemo(
    () =>
      contacts
        .map((c) => {
          const href = buildWaUrl(c.nomor, c.pesan || defaultPesan);
          if (!href) return null;
          return {
            label: c.label?.trim() || "Narahubung",
            nomor: c.nomor,
            href,
          };
        })
        .filter((item): item is { label: string; nomor: string; href: string } => item !== null),
    [contacts, defaultPesan]
  );

  if (!aktif || validContacts.length === 0) return null;

  const bottomClass = aboveStickyBar
    ? "bottom-[calc(5.25rem+env(safe-area-inset-bottom))]"
    : "bottom-[calc(1rem+env(safe-area-inset-bottom))]";

  if (validContacts.length === 1) {
    const single = validContacts[0];
    const ariaLabel = `Hubungi ${single.label} via WhatsApp`;
    return (
      <a
        href={single.href}
        target="_blank"
        rel="noopener noreferrer"
        aria-label={ariaLabel}
        title={ariaLabel}
        className={`fixed right-4 z-30 inline-flex h-13 w-13 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-black/15 transition-transform duration-150 hover:scale-105 hover:bg-[#1EBE5D] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 dark:shadow-black/40 ${bottomClass}`}
      >
        <WhatsAppIcon className="h-7 w-7" />
      </a>
    );
  }

  return (
    <>
      <AnimatePresence>
        {open && (
          <motion.div
            key="wa-backdrop"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16, ease: WA_EASE }}
            className="fixed inset-0 z-20"
            aria-hidden="true"
            onClick={() => setOpen(false)}
          />
        )}
      </AnimatePresence>

      <div className={`fixed right-4 z-30 flex flex-col items-end gap-2.5 ${bottomClass}`}>
        <AnimatePresence>
          {open && (
            <motion.div
              key="wa-menu"
              role="menu"
              aria-label="Pilih narahubung WhatsApp"
              initial={{ opacity: 0, y: 8, scale: 0.96 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 6, scale: 0.96 }}
              transition={{ duration: 0.18, ease: WA_EASE }}
              className="w-64 origin-bottom-right overflow-hidden rounded-[12px] border border-[#C6C6C8]/80 bg-white shadow-xl shadow-black/15 dark:border-[#262626] dark:bg-[#141414] dark:shadow-black/50"
            >
            <div className="flex items-center justify-between border-b border-[#C6C6C8]/60 px-3.5 py-2.5 dark:border-[#262626]">
              <span className="text-[13px] font-semibold text-black dark:text-[#F5F5F5]">
                Hubungi Narahubung
              </span>
              <button
                type="button"
                onClick={() => setOpen(false)}
                aria-label="Tutup daftar narahubung"
                className="inline-flex h-7 w-7 items-center justify-center rounded-full text-[#6B6B70] hover:bg-[#F2F2F7] hover:text-black dark:text-[#A1A1AA] dark:hover:bg-[#262626] dark:hover:text-[#F5F5F5]"
              >
                <X className="h-4 w-4" aria-hidden="true" />
              </button>
            </div>
            <ul className="max-h-60 divide-y divide-[#C6C6C8]/50 overflow-y-auto dark:divide-[#262626]">
              {validContacts.map((contact, idx) => (
                <li key={`${contact.nomor}-${idx}`}>
                  <a
                    href={contact.href}
                    target="_blank"
                    rel="noopener noreferrer"
                    role="menuitem"
                    onClick={() => setOpen(false)}
                    className="flex min-h-[48px] items-center gap-3 px-3.5 py-2.5 text-left transition-colors duration-100 hover:bg-[#F9F9FB] active:bg-[#E3F1E8] dark:hover:bg-[#1F1F1F] dark:active:bg-[#122D1E]"
                  >
                    <span className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#E3F1E8] text-[#15803D] dark:bg-[#122D1E] dark:text-[#4ADE80]">
                      <WhatsAppIcon className="h-4 w-4" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[14px] font-medium text-black dark:text-[#F5F5F5]">
                        {contact.label}
                      </span>
                      <span className="block truncate text-[12px] text-[#6B6B70] tabular-nums dark:text-[#A1A1AA]">
                        {formatDisplayPhone(contact.nomor)}
                      </span>
                    </span>
                  </a>
                </li>
              ))}
            </ul>
          </motion.div>
        )}
        </AnimatePresence>

        <button
          type="button"
          onClick={() => setOpen((prev) => !prev)}
          aria-expanded={open}
          aria-haspopup="menu"
          aria-label="Hubungi narahubung via WhatsApp"
          title="Hubungi narahubung via WhatsApp"
          className="inline-flex h-13 w-13 items-center justify-center rounded-full bg-[#25D366] text-white shadow-lg shadow-black/15 transition-transform duration-150 ease-out hover:scale-105 hover:bg-[#1EBE5D] active:scale-95 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[#15803D] focus-visible:ring-offset-2 dark:shadow-black/40"
        >
          <AnimatePresence mode="wait" initial={false}>
            {open ? (
              <motion.span
                key="wa-close"
                initial={{ opacity: 0, rotate: -45, scale: 0.8 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: 45, scale: 0.8 }}
                transition={{ duration: 0.14, ease: WA_EASE }}
                className="inline-flex"
              >
                <X className="h-6 w-6" aria-hidden="true" />
              </motion.span>
            ) : (
              <motion.span
                key="wa-icon"
                initial={{ opacity: 0, rotate: 45, scale: 0.8 }}
                animate={{ opacity: 1, rotate: 0, scale: 1 }}
                exit={{ opacity: 0, rotate: -45, scale: 0.8 }}
                transition={{ duration: 0.14, ease: WA_EASE }}
                className="inline-flex"
              >
                <WhatsAppIcon className="h-7 w-7" />
              </motion.span>
            )}
          </AnimatePresence>
        </button>
      </div>
    </>
  );
}
