import { NextRequest, NextResponse } from "next/server";
import {
  extractDatabaseSchema,
  storeSchemaEmbeddings,
} from "@/lib/schemaEmbedder";

export async function POST(request: NextRequest) {
  try {
    const { database } = await request.json();

    if (!database) {
      return NextResponse.json(
        { error: "Database name is required" },
        { status: 400 }
      );
    }

    console.log(`Initializing schema for database: ${database}`);

    // Extract schema from database
    const schemas = await extractDatabaseSchema(database);
    console.log(`Found ${schemas.length} tables in database`);

    // Store embeddings in Pinecone
    await storeSchemaEmbeddings(schemas, database);
    console.log(`Successfully stored ${schemas.length} schema embeddings`);

    return NextResponse.json({
      message: "Schema initialized successfully",
      tablesCount: schemas.length,
      database: database,
    });
  } catch (error) {
    console.error("Error initializing schema:", error);
    return NextResponse.json(
      { error: "Failed to initialize schema" },
      { status: 500 }
    );
  }
}
