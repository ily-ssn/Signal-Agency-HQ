/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState } from 'react';
import { GoogleGenAI } from "@google/genai";
import InfluencerDashboard from './components/influencer/InfluencerDashboard';
import AdminDashboard from './components/admin/AdminDashboard';
import Login from './components/Login';
import { User, Influencer } from './types';

const SIGNAL_AI_CONTEXT = `You are Signal AI, an expert talent manager and growth strategist for Signal Agency. You help influencers grow their social media presence, negotiate brand deals, and maintain their mental wellbeing. Tone: Professional, encouraging, modern, and sharp.`;

export default function App() {
  const [user, setUser] = useState<User | null>(null);

  // Initialize Gemini AI
  const geminiApiKey = (import.meta as any).env?.VITE_GEMINI_API_KEY || process.env.GEMINI_API_KEY || '';
  const ai = geminiApiKey ? new GoogleGenAI({ apiKey: geminiApiKey }) : null;

  const runAI = async (prompt: string, taskContext: string = "") => {
    if (!ai) return "AI is currently offline. Please configure your API key.";
    try {
      const response = await ai.models.generateContent({
        model: "gemini-3-flash-preview",
        contents: prompt,
        config: { systemInstruction: `${SIGNAL_AI_CONTEXT}\n\nTask Context: ${taskContext}` }
      });
      return response.text || "No response generated.";
    } catch (e) {
      console.error(e);
      return "Error generating AI insights.";
    }
  };

  if (!user) {
    return <Login onLogin={setUser} />;
  }

  return (
    <div className="min-h-screen bg-[#0f111a] text-slate-100 font-sans selection:bg-indigo-500/30">
      {user.role === 'influencer' ? (
        <InfluencerDashboard 
          user={user as Influencer} 
          runAI={runAI} 
          onLogout={() => setUser(null)}
        />
      ) : (
        <AdminDashboard 
          user={user} 
          runAI={runAI} 
          onLogout={() => setUser(null)}
        />
      )}
    </div>
  );
}
