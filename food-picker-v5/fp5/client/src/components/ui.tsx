import { motion, type HTMLMotionProps } from "framer-motion";
import type { ReactNode } from "react";
import { Drawer } from "vaul";
import { assetUrl } from "@/lib/api";
import { haptic, sfx } from "@/lib/fx";
import { cn } from "@/lib/util";

export function Card({ className, children, ...p }: HTMLMotionProps<"div">) {
  return (
    <motion.div layout initial={{ opacity: 0, y: 14 }} animate={{ opacity: 1, y: 0 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}
      className={cn("relative rounded-[22px] bg-bg2/90 p-4 shadow-[0_1px_0_rgba(255,255,255,0.06)_inset]", className)} {...p}>
      {children as ReactNode}
    </motion.div>
  );
}

export function SectionTitle({ icon, children, right }: { icon?: ReactNode; children: ReactNode; right?: ReactNode }) {
  return (
    <div className="mb-3 flex items-center justify-between">
      <div className="flex items-center gap-2 text-[15px] font-semibold text-label">{icon}{children}</div>
      {right}
    </div>
  );
}

type BtnKind = "filled" | "tinted" | "gray" | "plain" | "danger";
export function Btn({ kind = "filled", color = "cyan", className, children, onClick, disabled, ...p }: HTMLMotionProps<"button"> & { kind?: BtnKind; color?: "cyan" | "red" | "yellow" | "green" | "blue" | "purple" }) {
  const C: Record<string, string> = { cyan: "#64d2ff", red: "#ff453a", yellow: "#ffd60a", green: "#30d158", blue: "#0a84ff", purple: "#bf5af2" };
  const c = C[color];
  const style =
    kind === "filled" ? { background: c, color: color === "yellow" || color === "cyan" ? "#000" : "#fff" }
    : kind === "tinted" ? { background: c + "26", color: c }
    : kind === "gray" ? { background: "#2c2c2e", color: "#fff" }
    : kind === "danger" ? { background: "#ff453a26", color: "#ff453a" }
    : { background: "transparent", color: c };
  return (
    <motion.button whileTap={disabled ? undefined : { scale: 0.96 }} transition={{ type: "spring", stiffness: 600, damping: 30 }}
      onClick={e => { if (disabled) return; sfx.tap(); haptic("light"); onClick?.(e); }} disabled={disabled}
      className={cn("inline-flex items-center justify-center gap-1.5 rounded-[14px] px-4 py-3 text-[16px] font-semibold disabled:opacity-35", className)} style={style} {...p}>
      {children as ReactNode}
    </motion.button>
  );
}

export function Segmented<T extends string>({ value, onChange, items, className }: { value: T; onChange: (v: T) => void; items: { value: T; label: ReactNode }[]; className?: string }) {
  return (
    <div className={cn("relative flex rounded-[10px] bg-[#767680]/25 p-[2px]", className)}>
      {items.map(it => (
        <button key={it.value} onClick={() => { if (it.value !== value) { sfx.select(); haptic("light"); onChange(it.value); } }}
          className="relative z-10 flex-1 rounded-[8px] px-2 py-[7px] text-[13px] font-semibold">
          {value === it.value && <motion.div layoutId={`seg-${items.map(i => i.value).join()}`} className="absolute inset-0 -z-10 rounded-[8px] bg-[#636366] shadow-[0_3px_8px_rgba(0,0,0,.25)]" transition={{ type: "spring", stiffness: 500, damping: 38 }} />}
          {it.label}
        </button>
      ))}
    </div>
  );
}

export function Switch({ checked, onChange }: { checked: boolean; onChange: (v: boolean) => void }) {
  return (
    <button role="switch" aria-checked={checked} onClick={() => { haptic("light"); sfx.tap(); onChange(!checked); }}
      className={cn("relative h-[31px] w-[51px] shrink-0 rounded-full transition-colors duration-200", checked ? "bg-green" : "bg-[#39393d]")}>
      <motion.span layout transition={{ type: "spring", stiffness: 700, damping: 35 }}
        className="absolute top-[2px] h-[27px] w-[27px] rounded-full bg-white shadow-[0_3px_8px_rgba(0,0,0,.15),0_3px_1px_rgba(0,0,0,.06)]" style={{ left: checked ? 22 : 2 }} />
    </button>
  );
}

export function Row({ icon, title, sub, right, onClick, className }: { icon?: ReactNode; title: ReactNode; sub?: ReactNode; right?: ReactNode; onClick?: () => void; className?: string }) {
  const Comp: any = onClick ? motion.button : "div";
  return (
    <Comp {...(onClick ? { whileTap: { backgroundColor: "rgba(255,255,255,0.06)" }, onClick: () => { sfx.tap(); onClick(); } } : {})}
      className={cn("flex w-full items-center gap-3 px-4 py-3 text-left", className)}>
      {icon && <div className="flex h-[30px] w-[30px] shrink-0 items-center justify-center rounded-[8px] text-[17px]">{icon}</div>}
      <div className="min-w-0 flex-1">
        <div className="truncate text-[16px]">{title}</div>
        {sub && <div className="truncate text-[13px] text-label2">{sub}</div>}
      </div>
      {right}
    </Comp>
  );
}

export function Avatar({ user, size = 40, className }: { user: { emoji?: string; avatar?: string | null; name?: string }; size?: number; className?: string }) {
  return user.avatar
    ? <img src={assetUrl(user.avatar)} alt="" className={cn("shrink-0 rounded-full object-cover", className)} style={{ width: size, height: size }} />
    : <div className={cn("flex shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-[#3a3a3c] to-[#1c1c1e]", className)} style={{ width: size, height: size, fontSize: size * 0.5 }}>{user.emoji || "😈"}</div>;
}

export function Badge({ n }: { n: number }) {
  if (!n) return null;
  return (
    <motion.span initial={{ scale: 0 }} animate={{ scale: 1 }} className="absolute -right-2 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-red px-1 text-[11px] font-bold text-white">
      {n > 99 ? "99+" : n}
    </motion.span>
  );
}

export function Spinner({ className }: { className?: string }) {
  return (
    <svg className={cn("h-5 w-5 animate-spin", className)} viewBox="0 0 24 24">
      {Array.from({ length: 8 }).map((_, i) => (
        <rect key={i} x="11" y="2" width="2" height="6" rx="1" fill="currentColor" opacity={0.2 + (i / 8) * 0.8} transform={`rotate(${i * 45} 12 12)`} />
      ))}
    </svg>
  );
}

// iOS 底部抽屜（可下滑關閉）
export function Sheet({ open, onOpenChange, title, children, tall }: { open: boolean; onOpenChange: (o: boolean) => void; title?: ReactNode; children: ReactNode; tall?: boolean }) {
  return (
    <Drawer.Root open={open} onOpenChange={onOpenChange} shouldScaleBackground>
      <Drawer.Portal>
        <Drawer.Overlay className="fixed inset-0 z-[80] bg-black/50" />
        <Drawer.Content className={cn("fixed inset-x-0 bottom-0 z-[90] mx-auto flex max-w-[560px] flex-col rounded-t-[14px] bg-bg2 outline-none", tall ? "h-[92dvh]" : "max-h-[92dvh]")}>
          <div className="mx-auto mt-[6px] h-[5px] w-9 shrink-0 rounded-full bg-[#5a5a5f]" />
          {title && <Drawer.Title className="px-5 pb-2 pt-3 text-center text-[17px] font-semibold">{title}</Drawer.Title>}
          <Drawer.Description className="sr-only">sheet</Drawer.Description>
          <div className="pb-safe flex-1 overflow-y-auto px-4 pt-1">{children}</div>
        </Drawer.Content>
      </Drawer.Portal>
    </Drawer.Root>
  );
}

export function Stars({ v }: { v?: number }) {
  if (!v) return null;
  return <span className="text-yellow">★ <span className="text-label2">{v.toFixed(1)}</span></span>;
}
