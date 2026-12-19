# Andaaz Se 🍲

### Some recipes are measured. Some are remembered. And some are passed down, andaaz se.

**Andaaz Se** is a family recipe preservation platform designed to bring generations together through food, memories, and the unique cooking styles passed down within families.

It aims to transform cooking videos, voice recordings, and family recipes into beautifully organised digital recipe diaries — preserving not just the ingredients and instructions, but the personal touch behind every dish.

---

## ✨ About the Project

Every family has recipes that are remembered rather than measured. A pinch of this, a little of that, and instructions that have been passed down through generations.

Andaaz Se aims to preserve these recipes digitally so that family members can access, share, and revisit them from anywhere.

Rather than simply storing recipes, the platform focuses on preserving the original cooking style and memories associated with them.

## 🌿 Key Features

- **Family Recipe Diaries:** Organise recipes into individual family diaries, such as Dadi's Recipes, Nani's Recipes, and Mumma's Recipes.
- **Video-Based Recipe Creation:** Convert cooking videos into structured recipes.
- **Voice-Based Recipe Input:** Capture recipes through spoken instructions and recordings.
- **AI-Assisted Recipe Structuring:** Transform natural cooking instructions into organised ingredients and steps while preserving the cook's original andaaz.
- **Estimated Quantities:** Identify vague ingredient quantities without inventing exact measurements.
- **Cooking Memories:** Preserve cooking videos, photographs, and personal notes.
- **Shared Family Access:** Allow family members to access their shared recipe collection.

*Note: Some features are planned for backend and AI integration and are not yet fully operational.*

## 🛠️ Technology Stack

### Frontend
- React
- TypeScript
- Vite
- Tailwind CSS

### Planned Backend & AI Technologies
- Amazon Web Services (AWS)
- Amazon S3
- Amazon Cognito
- Amazon DynamoDB
- AWS Lambda and API Gateway
- Amazon Transcribe
- Amazon Bedrock
- Strands Agents
- FFmpeg

*The backend and AI integrations are under development. The technologies listed here represent the intended architecture, not necessarily completed integrations.*

## 🏗️ Project Architecture

The proposed workflow:

1. A family member uploads a cooking video or provides a voice recording.
2. The backend processes the media.
3. Speech transcription and video-frame extraction generate source information.
4. An AI agent structures the recipe while preserving the original cooking instructions.
5. The family member reviews and edits the generated recipe.
6. The approved recipe is saved in the appropriate family diary.

## 🚀 Getting Started

To run the frontend locally:

### Prerequisites
- Node.js
- npm
- Git

### Installation

Clone the repository:

```bash
git clone https://github.com/vijayanandanisingh/Andaaz-Se.git
```

Navigate to the frontend directory:

```bash
cd Andaaz-Se/web-app
```

Install dependencies:

```bash
npm install
```

Start the development server:

```bash
npm run dev
```

Open the local URL displayed in your terminal, usually:

```text
http://localhost:5173/
```

## 📁 Project Structure

```text
Andaaz-Se/
└── web-app/
    ├── public/
    ├── src/
    │   ├── assets/
    │   ├── components/
    │   ├── App.tsx
    │   └── index.css
    ├── package.json
    ├── index.html
    └── vite.config.ts
```

*The structure may evolve as development continues.*

## 👥 Team Contributions

| Team Member | Role | Key Responsibilities |
|---|---|---|
| Vijaya Nandani Singh | **Frontend Engineer & Application Integration Lead** | Frontend architecture, React + TypeScript development, UI/UX implementation, reusable components, GitHub repository setup, and frontend–backend–AI integration coordination. |
| Sonali | **Backend & Cloud Infrastructure Engineer** | AWS architecture, API development, media storage, video processing, speech transcription, and backend infrastructure. |
| Vidhi Chandra | **AI Engineer & Intelligent Recipe Processing** | Strands Agents, Amazon Bedrock integration, AI-powered recipe structuring, transcript analysis, and intelligent ingredient estimation. |

## 🎯 Our Vision

To make sure that no family recipe, cooking tradition, or little kitchen secret gets lost with time.

Because some of the best recipes don't come from cookbooks. They come from home.

---

**Andaaz Se — Preserving recipes, memories, and generations.**