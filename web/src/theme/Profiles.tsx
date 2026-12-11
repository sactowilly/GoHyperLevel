import { useState } from 'react';
import { MODULE_SECTIONS, PROFILES, hiddenForProfile, type Profile } from '../../../server/services/appearance-model';
import { Icon } from '../icons';
import { Modal } from '../ui';
import { update, useLook } from './store';

/**
 * Starter profiles ("Agency", "Coach & Courses", …): one click picks which areas of the menu stay visible.
 * A profile only fills the hidden list under Appearance → Visible areas; permissions are not touched,
 * hidden pages stay reachable (Show all areas or open their direct address). Offered once to new accounts, in the
 * Academy, and on the Appearance page.
 */

/** Which modules a profile keeps (highlighted) and which it hides (struck through). */
export function ProfilePreview({ profile }: { profile: Profile }) {
  const hidden = new Set(hiddenForProfile(profile.id));
  const kept = MODULE_SECTIONS.reduce((n, s) => n + s.modules.filter(([id]) => !hidden.has(id)).length, 0);
  return (
    <div data-tour="profile-preview">
      <p className="muted small" style={{ margin: '4px 0' }}>
        <b>{profile.label}</b>: {kept} areas stay visible and {hidden.size} are hidden. Dashboard and settings are always visible.
      </p>
      {MODULE_SECTIONS.map((s) => (
        <div key={s.id} className="ap-mod-sec">
          <h3>{s.label}</h3>
          <div className="ap-keep">
            {s.modules.map(([id, label]) => (
              <span key={id} className={hidden.has(id) ? 'off' : ''}>
                {label}
              </span>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export function ProfileGrid({ value, onPick, disabled }: { value: string; onPick: (p: Profile) => void; disabled?: boolean }) {
  return (
    <div className="ap-profiles" role="radiogroup" aria-label="Starter profile">
      {PROFILES.map((p) => (
        <button key={p.id} className={`ap-profile${value === p.id ? ' on' : ''}`} onClick={() => onPick(p)} disabled={disabled} role="radio" aria-checked={value === p.id} data-tour={`profile-${p.id}`}>
          <b>{p.label}</b>
          <span className="muted small">{p.text}</span>
        </button>
      ))}
    </div>
  );
}

/** Picks a profile with a preview, then applies it. Closing (✕, Esc) applies nothing. */
export function ProfilePickerModal({ onClose, intro }: { onClose: () => void; intro?: string }) {
  const look = useLook();
      // Starts with "Everything" (nothing hidden): applying without choosing never hides anything.
  const [pick, setPick] = useState<Profile>(PROFILES.find((p) => p.id === look.prefs.profile) ?? PROFILES[PROFILES.length - 1]);
  const locked = !!look.locks.modules;
  return (
    <Modal
      title="What do you work on?"
      onClose={onClose}
      wide
      footer={
        <>
          <button className="btn secondary" onClick={onClose}>
            Maybe later
          </button>
          <button
            className="btn"
            disabled={locked}
            onClick={async () => {
              await update({ hidden: hiddenForProfile(pick.id), profile: pick.id, asked: true });
              onClose();
            }}
            data-tour="profile-apply"
          >
            Apply
          </button>
        </>
      }
    >
      <p className="muted" style={{ marginTop: 0 }}>
        {intro ?? 'Choose a starter profile to hide the rest of the menu. This only changes what you see: nothing is deleted, permissions stay the same, and you can restore everything with “Show all areas.”'}
      </p>
      {locked && <p className="ap-lock">Set by your agency</p>}
      <ProfileGrid value={pick.id} onPick={setPick} disabled={locked} />
      <ProfilePreview profile={pick} />
    </Modal>
  );
}

/** First-run offer for a new account: shown once; ✕ / Esc / "Maybe later" remember that it was offered. */
export function ProfileOffer() {
  const [open, setOpen] = useState(true);
  if (!open) return null;
  return (
    <ProfilePickerModal
      intro="Welcome! Choose what you work on and we’ll hide unrelated areas from the menu so they’re easier to find. You can change this anytime under Settings → Appearance."
      onClose={() => {
        setOpen(false);
        void update({ asked: true });
      }}
    />
  );
}

/** Card for the Akademie: pick a profile (again). */
export function ProfilesCard() {
  const [open, setOpen] = useState(false);
  const look = useLook();
  const current = PROFILES.find((p) => p.id === look.prefs.profile);
  return (
    <div className="card" data-tour="academy-profiles" style={{ marginBottom: 14 }}>
      <h2>
        <Icon name="eyeOff" size={18} /> Customize your menu
      </h2>
      <p className="muted small" style={{ marginTop: 0 }}>
        Don’t need every area? Choose a starter profile (Agency, Coach & Courses, Trades, E-commerce, Sales) to hide what you don’t use. {current ? `Current: ${current.label}.` : ''}
      </p>
      <button className="btn small" onClick={() => setOpen(true)}>
        Choose a profile
      </button>
      {open && <ProfilePickerModal onClose={() => setOpen(false)} />}
    </div>
  );
}
