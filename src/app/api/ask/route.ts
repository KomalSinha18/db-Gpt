import { NextRequest, NextResponse } from "next/server";
import { generateSQL } from "@/lib/openai";
import { searchRelevantSchemas } from "@/lib/schemaEmbedder";

export async function POST(request: NextRequest) {
  try {
    const { prompt, database } = await request.json();

    if (!prompt) {
      return NextResponse.json(
        { error: "Prompt is required" },
        { status: 400 }
      );
    }

    if (!database) {
      return NextResponse.json(
        { error: "Database name is required" },
        { status: 400 }
      );
    }

    // Search for relevant schemas
    console.log(`Searching for relevant schemas for prompt: ${prompt}`);
    const relevantSchemas = await searchRelevantSchemas(prompt, database, 3);

    if (relevantSchemas.length === 0) {
      return NextResponse.json(
        {
          error:
            "No relevant schemas found. Please initialize the schema first.",
        },
        { status: 404 }
      );
    }

    // Generate SQL using OpenAi
    console.log("Generating SQL query with OpenAi");
    const sql = await generateSQL(prompt, relevantSchemas);

    return NextResponse.json({
      sql,
      relevantSchemas,
      prompt,
    });
  } catch (error) {
    console.error("Error generating SQL:", error);

    if (error instanceof Error) {
      return NextResponse.json({ error: error.message }, { status: 500 });
    }

    return NextResponse.json(
      { error: "Internal server error" },
      { status: 500 }
    );
  }
}
