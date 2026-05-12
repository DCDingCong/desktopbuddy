interface StatMeterProps {
  label: string;
  value: number;
  tone: 'rose' | 'mint' | 'amber';
}

export function StatMeter({ label, value, tone }: StatMeterProps) {
  return (
    <div className="stat-meter">
      <div className="stat-meter-label">
        <span>{label}</span>
        <span>{value}</span>
      </div>
      <div className="stat-meter-track">
        <span className={`stat-meter-fill stat-meter-${tone}`} style={{ width: `${value}%` }} />
      </div>
    </div>
  );
}
