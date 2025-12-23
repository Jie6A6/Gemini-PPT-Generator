export enum SlideType {
  TITLE = 'Title',
  CONTENT = 'Content',
  CHART = 'Chart',
  COMPARISON = 'Comparison'
}

export interface OutlineItem {
  slide_no: number;
  title: string;
  type: string;
  user_instruction?: string; // Optional field for user-specific prompt injection
}

export interface OutlineResponse {
  topic: string;
  outline: OutlineItem[];
}

export interface SlideDetail {
  slide_no: number;
  title: string;
  type: string;
  content: string[]; // Bullet points
  image_prompt: string;
  data_insight?: string;
  chart_type?: string;
}

export interface DetailedDeckResponse {
  slides: SlideDetail[];
}

export enum AppStep {
  INPUT = 0,
  OUTLINE_REVIEW = 1,
  GENERATING_DETAILS = 2,
  PREVIEW = 3
}
