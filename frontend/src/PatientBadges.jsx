import React from 'react';
import {Check} from 'lucide-react';
import './patient-badges.css';

const badges = [
  {key: 'extra_assistance', label: 'Extra Assistance', bit: 1},
  {key: 'vip', label: 'VIP', bit: 2},
  {key: 'international', label: 'International', bit: 4},
];

export function selectedPatientBadges(mask) {
  return badges.filter(({bit}) => mask & bit).map(({key}) => key);
}

function BadgeIcon({badge, replay}) {
  // A fresh URL starts a new playback even if the original GIF has finished.
  const gif = `/patient-badges/${badge.key}.gif${replay ? `?replay=${replay}` : ''}`;
  return <picture className="patient-badge-icon">
    <source media="(prefers-reduced-motion: no-preference)" srcSet={gif}/>
    <img src={`/patient-badges/${badge.key}.png`} alt="" width="18" height="18"/>
  </picture>;
}

export function PatientBadges({mask, replay}) {
  const shown = badges.filter(({bit}) => mask & bit);
  if (!shown.length) return null;

  return <span className="patient-badges">
    {shown.map(badge => <span key={badge.key} role="img" aria-label={badge.label} title={badge.label}>
      <BadgeIcon badge={badge} replay={replay}/>
    </span>)}
  </span>;
}

export function PatientBadgePicker({mask, onChange, disabled}) {
  return <fieldset className="patient-badge-picker" disabled={disabled}>
    <legend>Patient badges</legend>
    <div className="patient-badge-choices">
      {badges.map(badge => {
        const selected = Boolean(mask & badge.bit);
        return <button key={badge.key} type="button" className="patient-badge-choice"
          aria-label={badge.label} aria-pressed={selected} onClick={() => onChange(mask ^ badge.bit)}>
          <BadgeIcon badge={badge}/>
          {selected && <Check size={13} className="patient-badge-selected" aria-hidden="true"/>}
          <span className="patient-badge-tooltip" aria-hidden="true">{badge.label}</span>
        </button>;
      })}
    </div>
  </fieldset>;
}
