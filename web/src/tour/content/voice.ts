import type { Tour } from '../types';

/** Speech providers for each sub-account, the phone agent's custom voice, and push-to-talk in the HyperLevel Agent. */
export const VOICE_TOURS: Tour[] = [
  {
    id: 'voice',
    title: "Voice & speech recognition",
    summary: "Your own voice for the phone agent and AI agent, a microphone button, voicemail as text – with your provider (ElevenLabs, OpenAI, Deepgram, local …).",
    icon: 'audio',
    group: 'ai',
    perm: 'settings',
    minutes: 6,
    routes: ['settings/voice'],
    keywords: 'voice speech text to speech transcription tts stt elevenlabs deepgram cartesia whisper phone voicemail microphone read aloud dictate live stream',
    learned: ['Choose speech and transcription providers, then test a voice', 'Use a custom voice for phone calls, live or in recording turns', 'Set up the microphone and read-aloud controls in the AI agent', 'Get voicemail transcriptions automatically'],
    docs: { label: "Voice", file: 'voice' },
    steps: [
      { title: 'Voice and speech recognition', route: 'settings/voice', target: 'voice-page', text: 'Choose which providers {brand} uses to speak and listen on calls, in the AI agent, and for voicemail. Add your keys under **AI providers**. Without a provider, existing phone behavior stays the same.' },
      { title: 'Text to speech', target: 'voice-tts', text: 'Choose the provider, model, language, and speaking rate. “Automatic” uses the routing set under AI providers. Providers marked “Live” can stream during phone calls.' },
      { title: 'Voice', target: 'voice-voice', text: 'Select **Load voices** to see the provider’s available voices. You can also enter a voice ID, such as the ID of a custom cloned voice.' },
      { title: 'Test a voice', target: 'voice-test', text: 'Play a sentence with the current settings before saving them. Check that the voice, pace, and language sound right.' },
      { title: 'Speech recognition', target: 'voice-stt', text: 'Choose the provider that turns speech into text. Deepgram and AssemblyAI support live phone transcription; other providers process one recording at a time. Use **Test microphone** to check the provider and microphone.' },
      { title: 'Custom phone voice', target: 'voice-phone-engine', text: 'Twilio voice is the default. Select “Custom provider” to use your provider for phone calls, live or in recording turns. Twilio takes over if the provider fails.' },
      { title: 'Next call plan', target: 'voice-phone-plan', text: 'See which transport and providers will be used and what is missing, such as a public HTTPS address for live streaming.' },
      { title: 'Response times', target: 'voice-latency', optional: true, text: 'After your first calls, compare the response times for transcription, AI, and speech output. Under one second usually feels responsive.', missing: 'Response times appear here after calls use your custom voice.' },
      { title: 'HyperLevel Agent', target: 'voice-agent', text: 'The microphone button records speech, transcribes it, and puts the text in the input for review. You can also have replies read aloud. CRM changes always require your confirmation.' },
      { title: 'Voicemail', target: 'voice-voicemail', text: 'Transcribe voicemails with your speech provider and optionally add a short summary. Turn off Twilio transcription when you use this option.' },
    ],
  },
];
