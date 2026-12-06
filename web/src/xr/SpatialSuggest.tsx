import { useEffect, useState } from 'react';
import type { SpatialMode } from '../../../server/services/appearance-model';
import { Icon } from '../icons';
import { spatialOf, update, useLook } from '../theme/store';
import { xrSupport } from './detect';
import './suggest.css';

/**
 * The quiet suggestion for a browser that offers WebXR but is not (yet) recognised as a headset – a PC with a headset, glasses with a
 * WebXR-capable browser, a headset whose user agent we do not know: "Turn on spatial mode?". A recognised headset needs no question
 * (the mode is on by itself), and nobody who said *Aus* or *An*, or closed this card once on this browser, is asked again.
 */

const KEY = 'pghl.spatialHint';

export const shouldSuggest = (i: { pref: SpatialMode; active: boolean; supported: boolean; dismissed: boolean }) => i.pref === 'auto' && !i.active && i.supported && !i.dismissed;

const readDismissed = () => {
  try {
    return localStorage.getItem(KEY) === '1';
  } catch {
    return false;
  }
};

export function SpatialSuggest() {
  const look = useLook();
  const [supported, setSupported] = useState(false);
  const [dismissed, setDismissed] = useState(readDismissed);
  useEffect(() => {
    let live = true;
    void xrSupport().then((s) => live && setSupported(s.vr || s.ar));
    return () => {
      live = false;
    };
  }, []);
  if (!shouldSuggest({ pref: look.prefs.spatial, active: spatialOf(look.prefs), supported, dismissed })) return null;
  const close = () => {
    try {
      localStorage.setItem(KEY, '1');
    } catch {
      /* private mode: asked again next time */
    }
    setDismissed(true);
  };
  return (
    <div className="xr-suggest" role="dialog" aria-label="Spatial mode suggestion" data-tour="xr-suggest">
      <Icon name="glasses" size={22} />
      <div className="xr-suggest-text">
        <strong>Using glasses or a headset?</strong>
        <span className="muted small">Your browser supports WebXR. Spatial mode makes everything large enough for gaze and pinch. You can change it anytime under Settings → Appearance.</span>
      </div>
      <button type="button" className="btn small" onClick={() => void update({ spatial: 'on' }).then(close)}>
        Turn on spatial mode
      </button>
      <button type="button" className="btn secondary small" onClick={close}>
        No, thanks
      </button>
      <button type="button" className="icon-btn" onClick={close} aria-label="Close">
        ✕
      </button>
    </div>
  );
}
