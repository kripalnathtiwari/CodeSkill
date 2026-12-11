import OpenAI from 'openai';

export const GENERAL_ATS_JD_SENTINEL = '__GENERAL_ATS_REVIEW__';

const hasValidOpenAiKey = (): boolean => {
  const key = (process.env.OPENAI_API_KEY || '').trim();
  return Boolean(key && key !== 'dummy_key_to_prevent_crash' && !key.startsWith('your_'));
};

const getOpenAiClient = (): OpenAI | null => {
  if (!hasValidOpenAiKey()) return null;
  return new OpenAI({ apiKey: process.env.OPENAI_API_KEY });
};

const TECH_AND_CAREER_SKILLS: string[] = [
  'javascript', 'typescript', 'python', 'java', 'c++', 'c#', 'c', 'go', 'golang', 'rust', 'ruby', 'php', 'swift', 'kotlin', 'scala', 'r',
  'react', 'react.js', 'next.js', 'nextjs', 'vue', 'vue.js', 'angular', 'svelte', 'html', 'html5', 'css', 'css3', 'tailwind css', 'tailwind', 'bootstrap', 'sass', 'redux',
  'node.js', 'nodejs', 'express', 'express.js', 'nestjs', 'django', 'flask', 'fastapi', 'spring boot', 'spring', 'laravel', 'asp.net', 'graphql', 'rest api', 'restful',
  'sql', 'mysql', 'postgresql', 'postgres', 'mongodb', 'redis', 'sqlite', 'oracle', 'firebase', 'supabase', 'prisma', 'mongoose', 'dynamodb', 'elasticsearch',
  'aws', 'azure', 'gcp', 'google cloud', 'docker', 'kubernetes', 'terraform', 'jenkins', 'github actions', 'ci/cd', 'linux', 'nginx', 'git', 'github',
  'machine learning', 'deep learning', 'nlp', 'computer vision', 'tensorflow', 'pytorch', 'scikit-learn', 'pandas', 'numpy', 'langchain', 'openai', 'llm', 'data science', 'power bi', 'tableau', 'excel',
  'data structures', 'algorithms', 'system design', 'oop', 'object oriented programming', 'microservices', 'websockets', 'socket.io', 'jwt', 'oauth',
  'jest', 'cypress', 'playwright', 'selenium', 'unit testing', 'agile', 'scrum', 'jira', 'figma', 'ui/ux', 'communication', 'leadership', 'problem solving', 'teamwork'
];

const STOP_WORDS = new Set([
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'have', 'will', 'your', 'you', 'are', 'our', 'not',
  'all', 'can', 'has', 'was', 'were', 'been', 'being', 'about', 'into', 'over', 'such', 'more', 'most',
  'other', 'some', 'than', 'then', 'them', 'they', 'their', 'there', 'these', 'those', 'what', 'when',
  'where', 'which', 'while', 'who', 'whom', 'why', 'how', 'work', 'working', 'experience', 'years',
  'year', 'using', 'used', 'strong', 'good', 'knowledge', 'skills', 'skill', 'ability', 'required',
  'preferred', 'looking', 'role', 'team', 'candidate', 'job', 'description', 'responsibilities',
  'requirements', 'including', 'should', 'must', 'plus', 'etc', 'also', 'well', 'both', 'each'
]);

const SECTION_PATTERNS: Array<{ name: string; pattern: RegExp }> = [
  { name: 'Summary', pattern: /\b(summary|objective|profile|about me|career objective)\b/i },
  { name: 'Skills', pattern: /\b(skills|technical skills|core competencies|tech stack|technologies)\b/i },
  { name: 'Experience', pattern: /\b(experience|work history|employment|internship|internships|work experience)\b/i },
  { name: 'Education', pattern: /\b(education|academic|qualification|qualifications|university|b\.?tech|b\.?e\.?|b\.?sc|m\.?tech|mca|bca|degree)\b/i },
  { name: 'Projects', pattern: /\b(projects|key projects|personal projects|academic projects)\b/i },
  { name: 'Certifications', pattern: /\b(certifications|certificates|awards|achievements|honors)\b/i },
];

const escapeRegex = (str: string) => str.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

const extractCatalogSkills = (text: string): string[] => {
  const found: string[] = [];
  for (const skill of TECH_AND_CAREER_SKILLS) {
    const pattern = new RegExp(`(^|[^a-z0-9])${escapeRegex(skill)}([^a-z0-9]|$)`, 'i');
    if (pattern.test(text)) {
      found.push(skill);
    }
  }
  return Array.from(new Set(found));
};

const extractMeaningfulTokens = (text: string): string[] => {
  const matches: string[] = text.toLowerCase().match(/[a-z][a-z0-9+#.-]{1,24}/g) ?? [];
  return matches.filter((tok) => tok.length >= 2 && !STOP_WORDS.has(tok));
};

export interface ExtractedResumeData {
  fullName: string;
  email: string;
  phone: string;
  skills: string[];
  experience: Array<{ company?: string; role?: string; startDate?: string; endDate?: string; summary?: string }>;
  education: Array<{ degree?: string; institution?: string; year?: string }>;
  sections: string[];
}

export class AtsAnalysisService {
  /**
   * Generates deterministic n-gram TF vector locally when OpenAI embeddings are unavailable.
   */
  static generateLocalEmbedding(text: string, dims = 256): number[] {
    const vec = new Array<number>(dims).fill(0);
    const tokens = extractMeaningfulTokens(text);
    for (const token of tokens) {
      let hash = 2166136261;
      for (let i = 0; i < token.length; i++) {
        hash ^= token.charCodeAt(i);
        hash = Math.imul(hash, 16777619);
      }
      const idx = Math.abs(hash) % dims;
      vec[idx] += 1;
    }
    const norm = Math.sqrt(vec.reduce((acc, v) => acc + v * v, 0));
    if (norm > 0) {
      for (let i = 0; i < dims; i++) vec[i] /= norm;
    }
    return vec;
  }

  /**
   * Generates embeddings for a given text using text-embedding-3-small, with deterministic local fallback.
   */
  static async generateEmbedding(text: string): Promise<number[]> {
    const clean = (text || '').trim();
    if (!clean) return new Array(256).fill(0);

    const openai = getOpenAiClient();
    if (!openai) {
      return this.generateLocalEmbedding(clean);
    }

    try {
      const response = await openai.embeddings.create({
        model: 'text-embedding-3-small',
        input: clean.substring(0, 8000),
      });
      return response.data[0].embedding;
    } catch (error) {
      console.warn('OpenAI embedding failed, falling back to deterministic local vector:', error instanceof Error ? error.message : error);
      return this.generateLocalEmbedding(clean);
    }
  }

  /**
   * Calculates cosine similarity between two vectors.
   */
  static cosineSimilarity(vecA: number[], vecB: number[]): number {
    const len = Math.min(vecA.length, vecB.length);
    if (len === 0) return 0;
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;
    for (let i = 0; i < len; i++) {
      dotProduct += vecA[i] * vecB[i];
      normA += vecA[i] * vecA[i];
      normB += vecB[i] * vecB[i];
    }
    if (normA === 0 || normB === 0) return 0;
    return dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
  }

  /**
   * Deterministic local parser for resume text when OpenAI is unconfigured or errors out.
   */
  static extractResumeDetailsLocally(resumeText: string): ExtractedResumeData {
    const text = (resumeText || '').trim();
    const lines = text.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

    const emailMatch = text.match(/[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}/);
    const phoneMatch = text.match(/(\+?\d{1,3}[\s.-]?)?\(?\d{3,5}\)?[\s.-]?\d{3,5}[\s.-]?\d{3,5}/);

    let fullName = 'Candidate';
    for (const line of lines.slice(0, 6)) {
      if (
        line.length >= 3 &&
        line.length <= 45 &&
        !line.includes('@') &&
        !/\d{3,}/.test(line) &&
        !/^(resume|curriculum vitae|cv|page \d)/i.test(line)
      ) {
        fullName = line;
        break;
      }
    }

    const skills = extractCatalogSkills(text);
    const sections = SECTION_PATTERNS.filter((s) => s.pattern.test(text)).map((s) => s.name);

    const expMatches = text.match(/\b(intern|engineer|developer|analyst|manager|designer|consultant|architect|lead|associate)\b[^\n]{0,80}/gi) || [];
    const experience = expMatches.slice(0, 5).map((line) => ({ role: line.trim() }));

    const eduMatches = text.match(/\b(b\.?tech|m\.?tech|b\.?e\.?|b\.?sc|m\.?sc|bca|mca|bachelor|master|ph\.?d|diploma|high school)\b[^\n]{0,80}/gi) || [];
    const education = eduMatches.slice(0, 4).map((line) => ({ degree: line.trim() }));

    return {
      fullName,
      email: emailMatch?.[0] || '',
      phone: phoneMatch?.[0]?.trim() || '',
      skills,
      experience,
      education,
      sections,
    };
  }

  /**
   * Extracts keywords, skills, and structure from resume text using GPT-4o with deterministic fallback.
   */
  static async extractResumeDetails(resumeText: string): Promise<ExtractedResumeData> {
    const openai = getOpenAiClient();
    if (!openai) {
      return this.extractResumeDetailsLocally(resumeText);
    }

    const prompt = `
      Extract the following information from the resume text below:
      - Full Name
      - Email
      - Phone
      - List of all skills (programming languages, tools, soft skills)
      - Experience (Company, Role, Start/End dates)
      - Education
      - Sections present (e.g., Summary, Experience, Projects, Certifications, Skills, Education)

      Return as a structured JSON object exactly like this:
      {
        "fullName": "...",
        "email": "...",
        "phone": "...",
        "skills": ["..."],
        "experience": [{"company": "...", "role": "...", "startDate": "...", "endDate": "..."}],
        "education": [{"degree": "...", "institution": "...", "year": "..."}],
        "sections": ["..."]
      }

      Resume Text:
      ${resumeText.substring(0, 10000)}
    `;

    try {
      const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      });
      const parsed = JSON.parse(response.choices[0].message.content || '{}');
      return {
        fullName: parsed.fullName || 'Candidate',
        email: parsed.email || '',
        phone: parsed.phone || '',
        skills: Array.isArray(parsed.skills) ? parsed.skills : [],
        experience: Array.isArray(parsed.experience) ? parsed.experience : [],
        education: Array.isArray(parsed.education) ? parsed.education : [],
        sections: Array.isArray(parsed.sections) ? parsed.sections : [],
      };
    } catch (error) {
      console.warn('OpenAI extractResumeDetails failed, using local extractor:', error instanceof Error ? error.message : error);
      return this.extractResumeDetailsLocally(resumeText);
    }
  }

  /**
   * Deterministic JD keyword extraction.
   */
  static extractJdDetailsLocally(jdText: string): { keywords: string[] } {
    const text = (jdText || '').trim();
    if (!text || text === GENERAL_ATS_JD_SENTINEL) {
      return { keywords: [] };
    }

    const catalogMatches = extractCatalogSkills(text);
    const freq = new Map<string, number>();
    for (const token of extractMeaningfulTokens(text)) {
      if (token.length >= 3) {
        freq.set(token, (freq.get(token) || 0) + 1);
      }
    }

    const topFrequent = Array.from(freq.entries())
      .filter(([, count]) => count >= 2)
      .sort((a, b) => b[1] - a[1])
      .slice(0, 10)
      .map(([word]) => word);

    const combined = Array.from(new Set([...catalogMatches, ...topFrequent])).slice(0, 25);
    return { keywords: combined };
  }

  /**
   * Extracts required skills and keywords from Job Description with local fallback.
   */
  static async extractJdDetails(jdText: string): Promise<{ keywords: string[] }> {
    if (!jdText || jdText.trim() === GENERAL_ATS_JD_SENTINEL) {
      return { keywords: [] };
    }

    const openai = getOpenAiClient();
    if (!openai) {
      return this.extractJdDetailsLocally(jdText);
    }

    const prompt = `
      Extract all required and preferred skills, tools, and certifications from this Job Description.
      Return as a structured JSON object exactly like this:
      {
        "keywords": ["skill1", "skill2"]
      }

      Job Description:
      ${jdText.substring(0, 10000)}
    `;

    try {
      const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      });
      const parsed = JSON.parse(response.choices[0].message.content || '{}');
      return {
        keywords: Array.isArray(parsed.keywords) ? parsed.keywords : [],
      };
    } catch (error) {
      console.warn('OpenAI extractJdDetails failed, using local extractor:', error instanceof Error ? error.message : error);
      return this.extractJdDetailsLocally(jdText);
    }
  }

  /**
   * Deterministic actionable suggestions tailored to actual resume content & missing JD keywords.
   */
  static generateLocalSuggestions(
    resumeText: string,
    jdText: string,
    missingKeywords: string[],
    resumeData?: ExtractedResumeData
  ): string[] {
    const suggestions: string[] = [];
    const trimmed = (resumeText || '').trim();
    const isGeneralReview = !jdText || jdText.trim() === GENERAL_ATS_JD_SENTINEL;

    if (trimmed.length < 120) {
      suggestions.push(
        'Very little selectable text was extracted from your CV. Ensure your resume is exported as a text-based PDF or DOCX (not a scanned image) and includes full project and experience details.'
      );
      return suggestions;
    }

    if (!isGeneralReview && missingKeywords.length > 0) {
      suggestions.push(
        `Incorporate missing role keywords naturally into your Skills and Experience bullets: ${missingKeywords.slice(0, 6).join(', ')}.`
      );
    }

    const foundSections = new Set((resumeData?.sections || []).map((s) => s.toLowerCase()));
    if (!foundSections.has('summary')) {
      suggestions.push('Add a concise 2-3 line Professional Summary at the top highlighting your target role, core stack, and key strengths.');
    }
    if (!foundSections.has('projects')) {
      suggestions.push('Include a Projects section with live or GitHub links, tech stack tags, and measurable outcomes.');
    }
    if (!foundSections.has('experience')) {
      suggestions.push('Add an Experience or Internships section detailing responsibilities with strong action verbs (Built, Designed, Optimized).');
    }

    const hasMetrics = /\b\d+(\.\d+)?\s*(%|x|ms|s|users|requests|projects|clients|k\b|m\b)/i.test(trimmed);
    if (!hasMetrics) {
      suggestions.push('Quantify your achievements with concrete metrics (e.g., "Reduced API latency by 35%" or "Served 1,200+ active users").');
    }

    if (!resumeData?.email || !resumeData?.phone) {
      suggestions.push('Ensure clear contact details (professional email and phone number) appear as selectable text at the top rather than inside header images.');
    }

    if ((resumeData?.skills?.length || 0) < 6) {
      suggestions.push('Expand your Technical Skills section grouped clearly by Languages, Frameworks, Databases, and Tools so ATS parsers capture them accurately.');
    }

    if (suggestions.length === 0) {
      suggestions.push('Strong ATS structure! Tailor bullet ordering so the achievements most relevant to your target role appear near the top.');
    }

    return suggestions.slice(0, 5);
  }

  /**
   * Generates AI suggestions for improving the resume based on JD, with deterministic fallback.
   */
  static async generateSuggestions(
    resumeText: string,
    jdText: string,
    missingKeywords: string[],
    resumeData?: ExtractedResumeData
  ): Promise<string[]> {
    const openai = getOpenAiClient();
    const isGeneralReview = !jdText || jdText.trim() === GENERAL_ATS_JD_SENTINEL;

    if (!openai || isGeneralReview) {
      return this.generateLocalSuggestions(resumeText, jdText, missingKeywords, resumeData);
    }

    const prompt = `
      You are an expert technical recruiter and ATS system. Review the candidate's resume against the job description.

      Missing critical keywords: ${missingKeywords.join(', ')}

      Provide 3-5 short, actionable suggestions to improve this resume for this specific job.
      Format as a JSON object with a "suggestions" array of strings:
      {
        "suggestions": ["Suggestion 1", "Suggestion 2"]
      }

      Resume:
      ${resumeText.substring(0, 5000)}

      Job Description:
      ${jdText.substring(0, 5000)}
    `;

    try {
      const response = await openai.chat.completions.create({
        model: 'gpt-4o',
        messages: [{ role: 'user', content: prompt }],
        response_format: { type: 'json_object' },
      });
      const parsed = JSON.parse(response.choices[0].message.content || '{"suggestions":[]}');
      if (Array.isArray(parsed.suggestions) && parsed.suggestions.length > 0) {
        return parsed.suggestions;
      }
      return this.generateLocalSuggestions(resumeText, jdText, missingKeywords, resumeData);
    } catch (error) {
      console.warn('OpenAI generateSuggestions failed, using local suggestions:', error instanceof Error ? error.message : error);
      return this.generateLocalSuggestions(resumeText, jdText, missingKeywords, resumeData);
    }
  }
}
