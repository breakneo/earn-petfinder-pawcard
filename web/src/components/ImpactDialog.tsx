import { useEffect, useRef } from "react";
import weightsData from "../data/pawcard_weights.json";
import type { AntiFraudState, Locale, PetProfile } from "../types";

interface ImpactDialogProps {
  open: boolean;
  locale: Locale;
  pet: PetProfile;
  antiFraud: AntiFraudState;
  onClose: () => void;
  onSimulateDuplicateCheck: () => void;
}

/**
 * Native <dialog closedby="any"> following Modern Web Guidance:
 * - No manual role="dialog", aria-modal, or Esc listener (browser handles natively)
 * - Safari fallback for light-dismiss when closedBy is unsupported
 * - overscroll-behavior: contain on dialog:modal & ::backdrop
 */
export function ImpactDialog({
  open,
  locale,
  pet,
  antiFraud,
  onClose,
  onSimulateDuplicateCheck,
}: ImpactDialogProps) {
  const dialogRef = useRef<HTMLDialogElement | null>(null);

  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;

    if (open && !dialog.open) {
      dialog.showModal();
    } else if (!open && dialog.open) {
      dialog.close();
    }
  }, [open]);

  // Safari fallback for closedby="any" light dismiss (pointerdown + pointerup outside bounds)
  useEffect(() => {
    const dialog = dialogRef.current;
    if (!dialog) return;
    if ("closedBy" in HTMLDialogElement.prototype) return;

    const isOutside = (e: PointerEvent) => {
      const r = dialog.getBoundingClientRect();
      return e.clientX < r.left || e.clientX > r.right || e.clientY < r.top || e.clientY > r.bottom;
    };

    let pressedOutside = false;
    const onDown = (e: PointerEvent) => {
      pressedOutside = isOutside(e);
    };
    const onUp = (e: PointerEvent) => {
      if (pressedOutside && isOutside(e)) {
        dialog.close();
      }
    };

    dialog.addEventListener("pointerdown", onDown);
    dialog.addEventListener("pointerup", onUp);
    return () => {
      dialog.removeEventListener("pointerdown", onDown);
      dialog.removeEventListener("pointerup", onUp);
    };
  }, []);

  return (
    <dialog
      ref={dialogRef}
      {...({ closedby: "any" } as Record<string, string>)}
      aria-labelledby="impact-dialog-title"
      className="impact-dialog"
      onClose={() => {
        if (dialogRef.current) {
          dialogRef.current.returnValue = "";
        }
        onClose();
      }}
    >
      <div className="impact-dialog-inner">
        <div className="impact-dialog-header">
          <h1 id="impact-dialog-title" className="impact-dialog-title">
            {locale === "zh"
              ? "成本透明度、隐私承诺与防刷实测面板"
              : "Impact, Cost & Anti-Fraud Transparency"}
          </h1>
          <form method="dialog" className="impact-dialog-close-form">
            <button type="submit" className="btn-secondary impact-close-btn" autoFocus>
              {locale === "zh" ? "关闭" : "Close"}
            </button>
          </form>
        </div>

        <div className="impact-grid">
          <section className="impact-block">
            <h2>{locale === "zh" ? "每 1,000 位月活用户运营成本" : "Monthly cost per 1,000 MAU"}</h2>
            <p className="impact-metric tabular-num">
              {locale === "zh" ? "$0.05 – $0.35 / 月" : "$0.05 – $0.35 / month"}
            </p>
            <ul className="impact-list">
              <li>
                {locale === "zh"
                  ? "静态站点托管 + 全球内容分发：$0.00（边缘免费额度）"
                  : "Static web hosting + global CDN: $0.00 (Cloudflare / GitHub Pages)"}
              </li>
              <li>
                {locale === "zh"
                  ? "照片取色、构图建议与缘分匹配：100% 浏览器本地运行，零算力服务器账单"
                  : "Photo palette, tips & buddy matching: 100% in-browser ($0.00 compute)"}
              </li>
              <li>
                {locale === "zh"
                  ? `轻量前端参考表体积：2.7 KB JSON（来源：${weightsData.data_source}，真实公开赛题训练）`
                  : `Bundled lookup weights: 2.7 KB JSON (source: ${weightsData.data_source})`}
              </li>
              <li>
                {locale === "zh"
                  ? "模拟筹款基准（每 1,000 月活）：约 $150.55 净额，对比传统直捐按钮 $65.78（约 2.29 倍）"
                  : "Simulated base net at 1,000 MAU: $150.55 vs $65.78 plain donate button (2.29x lift)"}
              </li>
            </ul>
          </section>

          <section className="impact-block">
            <h2>{locale === "zh" ? "本地防刷与感知指纹去重" : "Local duplicate guard & rate limits"}</h2>
            <dl className="impact-kv">
              <div>
                <dt>{locale === "zh" ? "当前照片 64 位感知指纹" : "Active photo 64-bit dHash"}</dt>
                <dd className="tabular-num">{pet.metrics.dhashHex}</dd>
              </div>
              <div>
                <dt>{locale === "zh" ? "已拦截重复刷卡次数" : "Duplicate uploads blocked"}</dt>
                <dd className="tabular-num">{antiFraud.duplicatesBlocked}</dd>
              </div>
              <div>
                <dt>{locale === "zh" ? "10 分钟频控计数" : "Rate-limit window usage"}</dt>
                <dd className="tabular-num">
                  {antiFraud.mintsInWindow} / {antiFraud.maxMintsPerWindow}
                </dd>
              </div>
            </dl>
            <button type="button" className="btn-secondary" onClick={onSimulateDuplicateCheck}>
              {locale === "zh"
                ? "演示重复照片拦截（触发去重）"
                : "Simulate duplicate upload check"}
            </button>
            {antiFraud.lastAlert && (
              <p className="impact-alert" role="status">
                {antiFraud.lastAlert[locale]}
              </p>
            )}
          </section>
        </div>

        <section className="impact-block impact-benchmark">
          <h2>
            {locale === "zh"
              ? "真实赛题离线验证与公平性审计（评委参考）"
              : "Offline Competition Benchmark & Fairness Audit (Judges)"}
          </h2>
          <ul className="impact-list tabular-num">
            <li>
              {locale === "zh"
                ? `数据源与防泄露划分：${weightsData.data_source} · 14,993 条领养样本（5,595 位救助人，5 折 GroupKFold 零重叠）+ 9,912 条 Pawpularity 照片元数据`
                : `Data & split: ${weightsData.data_source} · 14,993 adoption rows (5,595 rescuers, 5-fold GroupKFold) + 9,912 Pawpularity photo rows`}
            </li>
            <li>
              {locale === "zh"
                ? "折外验证指标：LightGBM QWK 0.1963 · Macro AUC 0.6154 · 紧急长留（>100天）AUC 0.7044 · 多分类 Brier 0.7312（前端轻量线性权重 QWK 0.1513 · 紧急 AUC 0.6602 · Brier 0.7377）"
                : "OOF benchmark: LightGBM QWK 0.1963 · Macro AUC 0.6154 · Urgent (>100d) AUC 0.7044 · Brier 0.7312 (browser linear export QWK 0.1513 · Urgent AUC 0.6602 · Brier 0.7377)"}
            </li>
            <li>
              {locale === "zh"
                ? "分群公平性实证：健康需照护宠滞留 35.9%（1.25x 加成）· 36月龄以上大龄宠 34.0% vs 幼宠 21.9%（+12.1 pp，1.121x）· 深色毛 vs 非深色 28.1% vs 27.9%（仅差 +0.21 pp，1.002x）"
                : "Subgroup audit: Health-issue slow rate 35.9% (1.25x boost) · Senior >36m 34.0% vs <=6m 21.9% (+12.1 pp, 1.121x) · Dark vs non-dark coat 28.1% vs 27.9% (+0.21 pp, 1.002x)"}
            </li>
          </ul>
        </section>

        <section className="impact-block impact-privacy">
          <h2>{locale === "zh" ? "零上传隐私与赛题合规声明" : "Privacy & dataset safety pledge"}</h2>
          <p>
            {locale === "zh"
              ? "0 张用户照片离开你的设备；本公网体验站不包含任何竞赛原始照片或原始数据行，所有收容所伙伴均为原创演示档案。严禁抓取外部站点，全部支持均为纯数字体验。公开联系邮箱：hi@breakneo.cv。"
              : "Zero user photos ever leave your browser. This public demo bundles zero competition photos or dataset rows; all shelter profiles are original illustrative companions. Pure digital fundraising with zero PetFinder.my scraping. Contact: hi@breakneo.cv."}
          </p>
        </section>
      </div>
    </dialog>
  );
}
