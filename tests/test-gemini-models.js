/**
 * List available Gemini models
 */

import { GoogleGenerativeAI } from '@google/generative-ai';
import env from '../server/config/env.js';

const genAI = new GoogleGenerativeAI(env.GEMINI_API_KEY);

async function listModels() {
    try {
        console.log('🔍 Fetching available Gemini models...\n');

        // The SDK doesn't have a direct listModels() in the free tier
        // Let's try commonly available models one by one

        const modelsToTest = [
            'gemini-pro',
            'gemini-1.5-pro',
            'gemini-1.5-flash',
            'gemini-1.5-flash-latest',
            'gemini-2.0-flash-exp',
            'models/gemini-pro',
            'models/gemini-1.5-pro',
            'models/gemini-1.5-flash',
        ];

        console.log('Testing models:\n');

        for (const modelName of modelsToTest) {
            try {
                const model = genAI.getGenerativeModel({ model: modelName });
                const result = await model.generateContent('Hello');
                const response = result.response.text();
                console.log(`✅ ${modelName} - WORKS (response: ${response.substring(0, 50)}...)`);
            } catch (err) {
                if (err.message.includes('404')) {
                    console.log(`❌ ${modelName} - NOT FOUND`);
                } else if (err.message.includes('quota') || err.message.includes('429')) {
                    console.log(`⚠️  ${modelName} - EXISTS but quota exceeded`);
                } else {
                    console.log(`❌ ${modelName} - ERROR: ${err.message.substring(0, 80)}`);
                }
            }
        }

        console.log('\n✅ Test complete!');

    } catch (error) {
        console.error('💥 Error:', error.message);
    }
}

listModels();
