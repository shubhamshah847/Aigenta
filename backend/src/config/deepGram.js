import {DeepgramClient} from '@deepgram/sdk'


const deepgramClient = new DeepgramClient({ apiKey: process.env.DEEPGRAM_API_KEY });

export default deepgramClient;