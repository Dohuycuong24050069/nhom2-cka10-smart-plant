// src/components/OledSim.jsx
import { memo } from 'react';
import { Monitor } from 'lucide-react';

export const OledSim = memo(function OledSim({ telemetry }) {
  const p1 = telemetry.pump1 ? 'ON ' : 'OFF';
  const p2 = telemetry.pump2 ? 'ON ' : 'OFF';
  const fan = telemetry.fan ? 'ON ' : 'OFF';

  return (
    <div className="rounded-2xl border border-slate-200/80 bg-white/85 p-4 shadow-sm backdrop-blur-md dark:border-white/15 dark:bg-slate-900/75">
      <div className="mb-3 flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Monitor className="h-4 w-4 text-sky-500" aria-hidden="true" />
          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
            Màn hình OLED 128×64 (Tại trạm)
          </h3>
        </div>
        <span className="text-[11px] font-mono text-slate-400">SSD1306</span>
      </div>

      <div className="rounded-xl border-4 border-slate-800 bg-[#050b14] p-3 font-pixel text-xs leading-5 text-cyan-300 shadow-inner">
        <div className="flex justify-between border-b border-cyan-900/60 pb-1 text-amber-300">
          <span>[{telemetry.estop ? 'E-STOP!' : telemetry.mode}]</span>
          <span>PLT:CHILI</span>
        </div>
        <div className="mt-1.5 grid grid-cols-2 gap-x-2">
          <span>T:{Number(telemetry.temperature).toFixed(1)}C</span>
          <span>H:{Number(telemetry.humidity).toFixed(1)}%</span>
          <span>L:{telemetry.lux}lx</span>
          <span>S:{Number(telemetry.soil).toFixed(1)}%</span>
        </div>
        <div className="mt-1.5 border-t border-cyan-900/60 pt-1 text-[11px] text-emerald-300">
          <div>
            P1:{p1} P2:{p2} FAN:{fan}
          </div>
          <div>{telemetry.estop ? 'ALL LOCKED' : 'SYS:OK (CAY OT)'}</div>
        </div>
      </div>
    </div>
  );
});
