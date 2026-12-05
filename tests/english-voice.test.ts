import { describe, expect, it } from 'vitest';
import { DEFAULT_GOODBYE, DEFAULT_GREETING, LANGUAGE, VOICES, cleanVoiceSettings, defaultVoiceSettings, gatherTwiml, spokenWhen, voiceTask, withVoiceDefaults } from '../server/services/voice-ai.js';
import { defaultVoiceSettings as providerDefaults } from '../server/services/voice-settings.js';
import { say } from '../server/services/twilio.js';

describe('English voice defaults', () => {
  it('speaks and recognizes US English with a supported English voice', () => {
    const settings = defaultVoiceSettings();
    expect(LANGUAGE).toBe('en-US');
    expect(settings).toMatchObject({ voice: 'Polly.Joanna-Neural', language: 'en-US' });
    expect(VOICES.some(v => v.id === 'Polly.Matthew-Neural')).toBe(true);
    expect(DEFAULT_GREETING).toBe('Hello, you are speaking with the digital assistant for {{location.name}}. How can I help you?');
    expect(DEFAULT_GOODBYE).toBe('Thank you for calling. Goodbye!');
    expect(gatherTwiml({ say: 'Hello', voice: settings.voice, action: 'https://example.com/next' })).toContain('language="en-US"');
    expect(say('Hello')).toContain('voice="Polly.Joanna" language="en-US"');
  });

  it('uses English for provider speech synthesis and transcription defaults', () => {
    expect(providerDefaults().tts.language).toBe('en');
    expect(providerDefaults().stt.language).toBe('en');
  });

  it('accepts the English policy language and explains unsupported languages in English', () => {
    expect(() => cleanVoiceSettings({ language: 'en-US' }, defaultVoiceSettings())).not.toThrow();
    expect(() => cleanVoiceSettings({ language: 'de-DE' }, defaultVoiceSettings())).toThrow('Language: English only (en-US)');
  });

  it('updates saved German defaults to English before the settings form saves them', () => {
    const updated = withVoiceDefaults({
      language: 'de-DE',
      voice: 'Polly.Vicki-Neural',
      greeting: 'Guten Tag, Sie sprechen mit dem digitalen Assistenten von {{location.name}}. Wie kann ich Ihnen helfen?',
      goodbye: 'Vielen Dank für Ihren Anruf. Auf Wiederhören!',
    });

    expect(updated).toMatchObject({
      voice: 'Polly.Joanna-Neural',
      language: 'en-US',
      greeting: 'Hello, you are speaking with the digital assistant for {{location.name}}. How can I help you?',
      goodbye: 'Thank you for calling. Goodbye!',
    });
    expect(() => cleanVoiceSettings(updated, updated)).not.toThrow();
  });

  it('keeps a supported voice and custom text from saved settings', () => {
    const custom = {
      voice: 'Polly.Matthew-Neural',
      greeting: 'Welcome to our office.',
      goodbye: 'Thanks for reaching out.',
      persona: 'Use a friendly, informal tone.',
      instructions: 'Route urgent calls to the office manager.',
    };

    expect(withVoiceDefaults({ ...custom, language: 'de-DE' })).toMatchObject({ ...custom, language: 'en-US' });
  });

  it('gives the phone model English instructions with unchanged tool fields', () => {
    const prompt = voiceTask({ persona: '', instructions: '' }, 'Example', ['book_appointment']);
    expect(prompt).toContain('Always speak English.');
    expect(prompt).toContain('args.calendar_id');
    expect(prompt).toContain('"say"');
    expect(spokenWhen('2026-12-02T15:30:00Z', 'America/Los_Angeles')).toContain('Wednesday');
    expect(spokenWhen('2026-12-02T15:30:00Z', 'America/Los_Angeles')).toContain('at 07:30');
  });
});
