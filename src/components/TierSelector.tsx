import './TierSelector.css';

interface TierSelectorProps {
  selectedTier: string;
  onTierChange: (tier: string) => void;
}

const TIERS = [
  { value: 'low_tier', label: 'Low Tier (Iron to Platinum)' },
  { value: 'emerald_plus', label: 'Emerald+' },
  { value: 'diamond_plus', label: 'Diamond+' },
  { value: 'master_plus', label: 'Master+' },
  { value: 'grandmaster_plus', label: 'Grandmaster+' }
];

export default function TierSelector({ selectedTier, onTierChange }: TierSelectorProps) {
  return (
    <div className="tier-selector">
      <label htmlFor="tier-select">Data Tier:</label>
      <select
        id="tier-select"
        value={selectedTier}
        onChange={(event) => onTierChange(event.target.value)}
      >
        {TIERS.map((tier) => (
          <option key={tier.value} value={tier.value}>
            {tier.label}
          </option>
        ))}
      </select>
    </div>
  );
}
