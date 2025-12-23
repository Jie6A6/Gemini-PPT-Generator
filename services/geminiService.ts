import { GoogleGenAI, Type, Schema } from "@google/genai";
import { OutlineResponse, DetailedDeckResponse, SlideDetail } from "../types";

// Variable to store the key in memory if set manually
let manualApiKey: string | null = null;

export const setGlobalApiKey = (key: string) => {
  manualApiKey = key;
  // Also save to localStorage for persistence across reloads
  if (typeof window !== 'undefined') {
    localStorage.setItem('gemini_api_key', key);
  }
};

// Helper to get a fresh client instance. 
// Priority: 
// 1. Manually set variable (runtime)
// 2. LocalStorage (persistence)
// 3. process.env.API_KEY (environment variable / build time)
// 4. window.aistudio (IDX environment)
const getAiClient = () => {
  const localKey = typeof window !== 'undefined' ? localStorage.getItem('gemini_api_key') : null;
  const key = manualApiKey || localKey || process.env.API_KEY;

  if (!key) {
    throw new Error("API Key is missing. Please log in or provide a key.");
  }
  return new GoogleGenAI({ apiKey: key });
};

const OUTLINE_MODEL = 'gemini-3-flash-preview'; 
const DETAIL_MODEL = 'gemini-3-pro-preview';
const REFINE_MODEL = 'gemini-3-pro-preview'; // Upgraded to Pro for better instruction following

export const generateOutline = async (topic: string, material: string): Promise<OutlineResponse> => {
  const ai = getAiClient();
  const prompt = `
    Input Topic: ${topic}
    Supplementary Material:
    ${material.substring(0, 30000)} -- (Truncated for safety if too long)
  `;

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      topic: { type: Type.STRING, description: "The refined main topic of the presentation" },
      outline: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            slide_no: { type: Type.INTEGER },
            title: { type: Type.STRING },
            type: { type: Type.STRING, description: "One of: Title, Content, Chart, Comparison" }
          },
          required: ["slide_no", "title", "type"]
        }
      }
    },
    required: ["topic", "outline"]
  };

  const response = await ai.models.generateContent({
    model: OUTLINE_MODEL,
    contents: prompt,
    config: {
      systemInstruction: `
        Role: You are a top-tier McKinsey strategy consultant.
        Task: Create a clear, logical 8-12 slide PPT outline based on the user's material.
        Constraint: Output strictly JSON. The structure must define the flow of the narrative.
      `,
      responseMimeType: "application/json",
      responseSchema: schema
    }
  });

  const text = response.text;
  if (!text) throw new Error("No response from Gemini");
  return JSON.parse(text) as OutlineResponse;
};

export const generateSlideDetails = async (outline: OutlineResponse, material: string): Promise<DetailedDeckResponse> => {
  const ai = getAiClient();
  const outlineStr = JSON.stringify(outline);
  
  const prompt = `
    Outline JSON: ${outlineStr}
    
    IMPORTANT: The Outline JSON may contain a "user_instruction" field for some slides. 
    You MUST strictly adhere to these specific instructions when generating the content for that slide.

    Full Material Context:
    ${material.substring(0, 50000)}
  `;

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      slides: {
        type: Type.ARRAY,
        items: {
          type: Type.OBJECT,
          properties: {
            slide_no: { type: Type.INTEGER },
            title: { type: Type.STRING },
            type: { type: Type.STRING },
            content: { 
              type: Type.ARRAY, 
              items: { type: Type.STRING },
              description: "Max 6 bullet points per slide." 
            },
            image_prompt: { type: Type.STRING, description: "A detailed prompt for an image generator." },
            data_insight: { type: Type.STRING, description: "Key data point extracted from text if applicable." },
            chart_type: { type: Type.STRING, description: "Recommended chart type (Bar, Line, Pie) if data exists." }
          },
          required: ["slide_no", "title", "content", "image_prompt"]
        }
      }
    },
    required: ["slides"]
  };

  const response = await ai.models.generateContent({
    model: DETAIL_MODEL,
    contents: prompt,
    config: {
      systemInstruction: `
        Role: You are a Visual Communication Expert and Presentation Architect.
        Task: Flesh out the content for each slide in the provided outline using the source material.
        Requirements:
        1. Professional, concise business language.
        2. Max 6 bullet points per slide.
        3. Identify opportunities for data visualization.
        4. Write vivid image prompts for each slide.
        5. IF a 'user_instruction' is provided for a slide, PRIORITIZE it over general rules.
      `,
      responseMimeType: "application/json",
      responseSchema: schema,
      // Use thinking config for complex detailing
      thinkingConfig: { thinkingBudget: 2048 } 
    }
  });

  const text = response.text;
  if (!text) throw new Error("No response from Gemini");
  return JSON.parse(text) as DetailedDeckResponse;
};

export const refineSlide = async (
  currentSlide: SlideDetail, 
  instruction: string, 
  additionalText: string, 
  imagePart?: { mimeType: string; data: string }
): Promise<SlideDetail> => {
  const ai = getAiClient();
  const slideStr = JSON.stringify(currentSlide);
  
  const parts: any[] = [];
  
  if (imagePart) {
    parts.push({
      inlineData: {
        mimeType: imagePart.mimeType,
        data: imagePart.data
      }
    });
  }

  // Enhanced prompt to force updates
  const textPrompt = `
    You are a senior presentation editor. You have been given a draft slide and specific feedback to improve it.

    Current Slide JSON:
    ${slideStr}

    USER FEEDBACK / INSTRUCTIONS:
    "${instruction || "Make the content more concise, punchy, and impact-oriented."}"

    ADDITIONAL CONTEXT TO INTEGRATE:
    "${additionalText || "None provided"}"

    TASK:
    Regenerate the slide JSON. 
    1. STRICTLY follow the User Feedback. If they say "shorten", remove words. If they say "add data", add placeholders or the provided text.
    2. Improve the 'content' bullet points to be "MECE" (Mutually Exclusive, Collectively Exhaustive) and action-oriented.
    3. If the user provided an image (see attached), use it to update the 'image_prompt' or extract data into 'data_insight'.
    4. Ensure 'slide_no' remains ${currentSlide.slide_no}.
    5. DO NOT just return the same JSON. You MUST make meaningful changes based on the input.
  `;

  parts.push({ text: textPrompt });

  const schema: Schema = {
    type: Type.OBJECT,
    properties: {
      slide_no: { type: Type.INTEGER },
      title: { type: Type.STRING },
      type: { type: Type.STRING },
      content: { 
        type: Type.ARRAY, 
        items: { type: Type.STRING }
      },
      image_prompt: { type: Type.STRING },
      data_insight: { type: Type.STRING },
      chart_type: { type: Type.STRING }
    },
    required: ["slide_no", "title", "content", "image_prompt"]
  };

  const response = await ai.models.generateContent({
    model: REFINE_MODEL,
    contents: { parts: parts },
    config: {
      systemInstruction: "You are a helpful and precise presentation editor. You always implement the user's requested changes.",
      responseMimeType: "application/json",
      responseSchema: schema,
      thinkingConfig: { thinkingBudget: 1024 } // Add thinking to plan the edit
    }
  });

  const text = response.text;
  if (!text) throw new Error("No response from Gemini");
  return JSON.parse(text) as SlideDetail;
};