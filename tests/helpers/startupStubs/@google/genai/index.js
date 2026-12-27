const Type = new Proxy({}, { get: (_t, k) => String(k) });
class GoogleGenAI { constructor() { this.models = { generateContent: async () => ({ text: "" }), generateContentStream: async () => ({}) }; } }
module.exports = { GoogleGenAI, Type, default: { GoogleGenAI, Type } };
