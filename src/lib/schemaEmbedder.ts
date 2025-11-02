import { db } from "./db";
import { generateEmbedding } from "./openai";
import { getPineconeIndex, SchemaEmbedding } from "./pinecone";

export interface TableSchema {
  tableName: string;
  columns: {
    columnName: string;
    dataType: string;
    isNullable?: string;
    columnDefault?: string;
    columnKey?: string;
  }[];
}

export const extractDatabaseSchema = async (
  databaseName: string
): Promise<TableSchema[]> => {
  try {
    // Query to get all tables and their columns
    const result = await db.$queryRaw<
      Array<{
        TABLE_NAME: string;
        COLUMN_NAME: string;
        DATA_TYPE: string;
        IS_NULLABLE: string;
        COLUMN_DEFAULT: string | null;
        COLUMN_KEY: string;
      }>
    >`
      SELECT 
        TABLE_NAME, 
        COLUMN_NAME, 
        DATA_TYPE,
        IS_NULLABLE,
        COLUMN_DEFAULT,
        COLUMN_KEY
      FROM INFORMATION_SCHEMA.COLUMNS 
      WHERE TABLE_SCHEMA = ${databaseName}
      ORDER BY TABLE_NAME, ORDINAL_POSITION
    `;

    // Group columns by table
    const tableMap = new Map<string, TableSchema>();

    result.forEach((row) => {
      if (!tableMap.has(row.TABLE_NAME)) {
        tableMap.set(row.TABLE_NAME, {
          tableName: row.TABLE_NAME,
          columns: [],
        });
      }

      tableMap.get(row.TABLE_NAME)!.columns.push({
        columnName: row.COLUMN_NAME,
        dataType: row.DATA_TYPE,
        isNullable: row.IS_NULLABLE,
        columnDefault: row.COLUMN_DEFAULT || undefined,
        columnKey: row.COLUMN_KEY,
      });
    });

    return Array.from(tableMap.values());
  } catch (error) {
    console.error("Error extracting database schema:", error);
    throw new Error("Failed to extract database schema");
  }
};

export const formatSchemaForEmbedding = (schema: TableSchema[]): string[] => {
  return schema.map((table) => {
    const columns = table.columns
      .map((col) => {
        let colDef = `${col.columnName} ${col.dataType}`;
        if (col.columnKey === "PRI") colDef += " (PRIMARY KEY)";
        if (col.columnKey === "MUL") colDef += " (INDEX)";
        if (col.columnKey === "UNI") colDef += " (UNIQUE)";
        if (col.isNullable === "NO") colDef += " (NOT NULL)";
        if (col.columnDefault) colDef += ` DEFAULT ${col.columnDefault}`;
        return colDef;
      })
      .join(", ");

    return `Table: ${table.tableName} (${columns})`;
  });
};

export const storeSchemaEmbeddings = async (
  schemas: TableSchema[],
  databaseName: string
): Promise<void> => {
  try {
    const index = await getPineconeIndex();
    const formattedSchemas = formatSchemaForEmbedding(schemas);

    const embeddings: SchemaEmbedding[] = [];

    for (const [i, schemaText] of formattedSchemas.entries()) {
      const embedding = await generateEmbedding(schemaText);
      const tableSchema = schemas[i];

      embeddings.push({
        id: `${databaseName}_${tableSchema.tableName}`,
        values: embedding,
        metadata: {
          table: tableSchema.tableName,
          schema_text: schemaText,
          database: databaseName,
        },
      });
    }

    // Upsert embeddings to Pinecone
    await index.upsert(embeddings);

    console.log(`Successfully stored ${embeddings.length} schema embeddings`);
  } catch (error) {
    console.error("Error storing schema embeddings:", error);
    throw new Error("Failed to store schema embeddings");
  }
};

export const searchRelevantSchemas = async (
  prompt: string,
  databaseName: string,
  topK: number = 3
): Promise<string[]> => {
  try {
    const index = await getPineconeIndex();
    const promptEmbedding = await generateEmbedding(prompt);

    const searchResult = await index.query({
      vector: promptEmbedding,
      topK,
      includeMetadata: true,
      filter: {
        database: { $eq: databaseName },
      },
    });

    return (
      searchResult.matches?.map(
        (match) => match.metadata?.schema_text as string
      ) || []
    );
  } catch (error) {
    console.error("Error searching relevant schemas:", error);
    throw new Error("Failed to search relevant schemas");
  }
};
