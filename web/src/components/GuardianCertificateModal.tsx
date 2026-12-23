import { useEffect, useId, useMemo, useRef, useState } from "react";
import { MEDIA_ASSETS_ENABLED, PET_MEDIA_SLOTS } from "../data/mediaSlots";
import {
  GUARDIAN_QR_URL,
  computeGuardianCertNumber,
  exportGuardianCertificatePng,
  formatGuardianCertPlaque,
  formatGuardianDedication,
  formatGuardianWaitBadge,
  getGuardianCertificateCopy,
  getGuardianVow,
  resolveDisplayPetNames,
} from "../lib/guardianCertificate";
import { generateQrMatrix } from "../lib/qrCode";
import type { Locale, PetProfile, ShelterBuddy } from "../types";
import { WaxSealEmblem } from "./WaxSealEmblem";

interface GuardianCertificateModalProps {
  open: boolean;
  userPet: PetProfile;
  matchedBuddy: ShelterBuddy;
  locale: Locale;
  playCeremony?: boolean;
  onClose: () => void;
}

function InlineQrSvg({ text, locale, size = 104 }: { text: string; locale: Locale; size?: number }) {
  const qr = useMemo(() => generateQrMatrix(text), [text]);
  const quiet = 2;
  const total = qr.size + quiet * 2;
  const cells: Array<{ x: number; y: number }> = [];
  for (let r = 0; r < qr.size; r++) {
    for (let c = 0; c < qr.size; c++) {
      if (qr.modules[r * qr.size + c]) {
        cells.push({ x: c + quiet, y: r + quiet });
      }
    }
  }
  return (
    <svg
      viewBox={`0 0 ${total} ${total}`}
      width={size}
      height={size}
      shapeRendering="crispEdges"
      className="cert-qr-svg"
      role="img"
      aria-label={locale === "zh" ? "示例救助卡二维码" : "Demo shelter card QR code"}
    >
      <rect x="0" y="0" width={total} height={total} fill="#FFFFFF" />
      {cells.map((cell, idx) => (
        <rect key={idx} x={cell.x} y={cell.y} width="1" height="1" fill="#111111" />
      ))}
    </svg>
  );
}

function CornerFiligreeSvg({ className }: { className: string }) {
  return (
    <svg
      viewBox="0 0 64 64"
      width="44"
      height="44"
      className={`cert-corner-filigree ${className}`}
      aria-hidden="true"
      focusable="false"
    >
      <path d="M4 54 L4 4 L54 4" fill="none" stroke="#C6953B" strokeWidth="2.2" strokeLinecap="round" />
      <path d="M12 44 Q14 14 44 12" fill="none" stroke="rgba(198,149,59,0.68)" strokeWidth="1.2" />
      <ellipse cx="20" cy="20" rx="6.5" ry="3" transform="rotate(-45 20 20)" fill="rgba(198,149,59,0.58)" />
      <ellipse cx="33" cy="13" rx="5.5" ry="2.6" transform="rotate(-14 33 13)" fill="rgba(198,149,59,0.52)" />
      <ellipse cx="13" cy="33" rx="5.5" ry="2.6" transform="rotate(-76 13 33)" fill="rgba(198,149,59,0.52)" />
      <circle cx="9" cy="9" r="2.6" fill="#B58024" />
    </svg>
  );
}

export function GuardianCertificateModal({
  open,
  userPet,
  matchedBuddy,
  locale,
  playCeremony = false,
  onClose,
}: GuardianCertificateModalProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);
  const titleId = useId();
  const [downloadState, setDownloadState] = useState<"idle" | "saving" | "saved">("idle");
  const pressedOutsideRef = useRef(false);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if (open) {
      setDownloadState("idle");
      if (!dialog.open) {
        dialog.showModal();
      }
    } else if (dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Progressive fallback for Safari where `<dialog closedby="any">` light-dismiss is unsupported
  const isOutsideDialog = (e: React.PointerEvent<HTMLDialogElement>) => {
    const dialog = dialogRef.current;
    if (!dialog) return false;
    const r = dialog.getBoundingClientRect();
    return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
  };

  const { userName, buddyName } = resolveDisplayPetNames(userPet, matchedBuddy, locale);
  const certNo = computeGuardianCertNumber(userPet, matchedBuddy);
  const vow = getGuardianVow(locale);
  const copy = getGuardianCertificateCopy(locale);
  const shelterRegion = locale === "zh" ? matchedBuddy.shelterRegionZh : matchedBuddy.shelterRegion;
  const userSwatches = [userPet.palette.primary, userPet.palette.secondary, userPet.palette.accent];
  const buddySwatches = [
    matchedBuddy.palette.primary,
    matchedBuddy.palette.secondary,
    matchedBuddy.palette.accent,
  ];
  const isLongNamePair = userName.length + buddyName.length > 20;

  const userThumb =
    userPet.photoDataUrl ?? (MEDIA_ASSETS_ENABLED ? PET_MEDIA_SLOTS[userPet.id]?.portraitUrl : null) ?? null;
  const buddyThumb =
    (MEDIA_ASSETS_ENABLED ? PET_MEDIA_SLOTS[matchedBuddy.id]?.portraitUrl : null) ?? null;

  const handleDownload = async () => {
    setDownloadState("saving");
    const ok = await exportGuardianCertificatePng(userPet, matchedBuddy, locale);
    setDownloadState(ok ? "saved" : "idle");
  };

  return (
    <dialog
      ref={dialogRef}
      className={`guardian-cert-dialog ${playCeremony ? "is-ceremony" : ""}`}
      aria-labelledby={titleId}
      data-testid="guardian-cert-dialog"
      {...({ closedby: "any" } as Record<string, string>)}
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        onClose();
      }}
      onPointerDown={(e) => {
        pressedOutsideRef.current = isOutsideDialog(e);
      }}
      onPointerUp={(e) => {
        if (
          typeof HTMLDialogElement !== "undefined" &&
          !("closedBy" in HTMLDialogElement.prototype) &&
          pressedOutsideRef.current &&
          isOutsideDialog(e)
        ) {
          dialogRef.current?.close();
        }
        pressedOutsideRef.current = false;
      }}
    >
      <div className="cert-dialog-shell">
        <div className="cert-dialog-topbar">
          <p className="cert-dialog-label">
            {locale === "zh" ? "鎏金守护证书 · 专属典藏预览" : "Gilded Guardian Certificate · Keepsake Edition"}
          </p>
          <button
            type="button"
            className="cert-close-icon-btn"
            aria-label={locale === "zh" ? "关闭鎏金守护证书窗口" : "Close Guardian Certificate dialog"}
            data-testid="guardian-cert-close"
            onClick={() => dialogRef.current?.close()}
          >
            <svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true">
              <line x1="6" y1="6" x2="18" y2="18" />
              <line x1="18" y1="6" x2="6" y2="18" />
            </svg>
          </button>
        </div>

        {/* Tactile Museum-Grade Cotton Paper Certificate Sheet */}
        <div className="cert-paper-sheet" data-testid="guardian-cert-sheet">
          <div className="cert-inner-frame">
            <CornerFiligreeSvg className="is-tl" />
            <CornerFiligreeSvg className="is-tr" />
            <CornerFiligreeSvg className="is-bl" />
            <CornerFiligreeSvg className="is-br" />

            {/* Starlight ceremony shimmer (strictly prefers-reduced-motion: no-preference) */}
            {playCeremony && (
              <div className="cert-ceremony-sparkles" aria-hidden="true">
                <span className="cert-spark s1">✦</span>
                <span className="cert-spark s2">✦</span>
                <span className="cert-spark s3">✦</span>
                <span className="cert-spark s4">✦</span>
              </div>
            )}

            <header className="cert-sheet-header">
              <div className="cert-crest-rule" aria-hidden="true">
                <span className="cert-rule-line" />
                <svg viewBox="0 0 20 20" width="16" height="16" className="cert-crest-star">
                  <path d="M10 1 Q10 10 19 10 Q10 10 10 19 Q10 10 1 10 Q10 10 10 1 Z" fill="#C6953B" />
                </svg>
                <span className="cert-rule-line" />
              </div>
              <p className="cert-archive-kicker">{copy.archiveKicker}</p>
              <h1 id={titleId} className="cert-main-title">
                {copy.mainTitle}
              </h1>
              <p className="cert-number-plaque" data-testid="guardian-cert-number">
                {formatGuardianCertPlaque(certNo, locale)}
              </p>
            </header>

            {/* Paired Brass-Rimmed Pet Medallions */}
            <div className="cert-medallions-row">
              <figure className="cert-medallion-col">
                <div className="cert-brass-ring">
                  {userThumb ? (
                    <img
                      src={userThumb}
                      alt={locale === "zh" ? `${userName} 守护纪念肖像` : `${userName} guardian portrait`}
                      className="cert-medallion-img"
                    />
                  ) : (
                    <div
                      className="cert-medallion-fallback"
                      style={{ backgroundColor: userPet.palette.secondary }}
                    />
                  )}
                </div>
                <figcaption className="cert-medallion-caption">
                  <strong>{userName}</strong>
                  <span className="cert-coat-dots" aria-hidden="true" data-testid="guardian-cert-user-swatches">
                    {userSwatches.map((hex, idx) => (
                      <span
                        key={idx}
                        className="cert-coat-dot"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                  <span>{copy.userRoleCaption}</span>
                </figcaption>
              </figure>

              <div className="cert-center-heart" aria-hidden="true">
                ♥
              </div>

              <figure className="cert-medallion-col">
                <div className="cert-brass-ring is-shelter">
                  {buddyThumb ? (
                    <img
                      src={buddyThumb}
                      alt={locale === "zh" ? `${buddyName} 待领养伙伴肖像` : `${buddyName} shelter portrait`}
                      className="cert-medallion-img"
                    />
                  ) : (
                    <div
                      className="cert-medallion-fallback"
                      style={{ backgroundColor: matchedBuddy.palette.secondary }}
                    />
                  )}
                  <span className="cert-wait-tag">
                    {formatGuardianWaitBadge(matchedBuddy.waitDays, locale)}
                  </span>
                </div>
                <figcaption className="cert-medallion-caption">
                  <strong>{buddyName}</strong>
                  <span className="cert-coat-dots" aria-hidden="true" data-testid="guardian-cert-buddy-swatches">
                    {buddySwatches.map((hex, idx) => (
                      <span
                        key={idx}
                        className="cert-coat-dot"
                        style={{ backgroundColor: hex }}
                      />
                    ))}
                  </span>
                  <span>{copy.buddyRoleCaption}</span>
                </figcaption>
              </figure>
            </div>

            {/* Warm Vow & Pairing Dedication (embossed directly on cotton paper, matching 1200x1500 PNG 1:1) */}
            <div className="cert-vow-block" data-testid="guardian-cert-vow-block">
              <div className="cert-vow-divider" aria-hidden="true">
                <span className="cert-vow-rule" />
                <span className="cert-vow-diamond" />
                <span className="cert-vow-rule" />
              </div>
              <p className="cert-vow-quote">
                {vow.line1}
                <br />
                {vow.line2}
              </p>
              <p className="cert-dedication-line">
                {formatGuardianDedication(userName, buddyName, shelterRegion, locale)}
              </p>
            </div>

            {/* Bottom Keepsake Band: 3D Wax Seal + Brushed Brass Nameplate + Scannable QR */}
            <div className="cert-bottom-band">
              <div className="cert-seal-and-plate">
                <div className="cert-wax-seal-wrap" data-testid="guardian-cert-wax-seal">
                  <WaxSealEmblem locale={locale} size={86} withRibbons />
                </div>
                <div className="cert-metallic-nameplate" data-testid="guardian-cert-nameplate">
                  <span className="cert-plate-kicker">{copy.nameplateKicker}</span>
                  <strong className={`cert-plate-names ${isLongNamePair ? "is-long-name" : ""}`}>
                    <span className="cert-plate-pet">{userName}</span>
                    <span className="cert-plate-heart" aria-hidden="true">
                      ♥
                    </span>
                    <span className="cert-plate-pet">{buddyName}</span>
                  </strong>
                  <span className="cert-plate-sub">{copy.nameplateSub}</span>
                </div>
              </div>

              <div className="cert-qr-plaque">
                <InlineQrSvg text={GUARDIAN_QR_URL} locale={locale} size={86} />
                <span className="cert-qr-caption">{copy.qrCaption}</span>
              </div>
            </div>

            <p className="cert-honesty-footer">{copy.honestyFooter}</p>
          </div>
        </div>

        {/* Clean Action Bar */}
        <div className="cert-dialog-actions">
          <button
            type="button"
            className="btn-primary cert-download-btn"
            data-testid="guardian-cert-download"
            disabled={downloadState === "saving"}
            autoFocus
            onClick={() => void handleDownload()}
          >
            {downloadState === "saved"
              ? locale === "zh"
                ? "✓ 已导出高清鎏金守护证书"
                : "✓ Saved Guardian Certificate"
              : locale === "zh"
              ? "下载高清鎏金守护证书"
              : "Download Certificate"}
          </button>
          <button
            type="button"
            className="btn-secondary compact-btn"
            onClick={() => dialogRef.current?.close()}
          >
            {locale === "zh" ? "返回页面" : "Done"}
          </button>
        </div>
      </div>
    </dialog>
  );
}
