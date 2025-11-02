# Nova DB

A Next.js full-stack web application that converts natural language prompts into SQL queries using OpenAI GPT-4, stores database schema embeddings in Pinecone, and executes queries on MySQL databases with a beautiful ShadCN UI.

## 🧩 Core Features

### 1. Schema Initialization (`/api/init-schema`)

- Connects to MySQL database
- Extracts schema using `INFORMATION_SCHEMA.COLUMNS`
- Formats schema information
- Generates embeddings using OpenAI's embedding model
- Stores vectors in Pinecone with metadata

### 2. Natural Language to SQL (`/api/ask`)

- Accepts user prompts in natural language
- Generates embeddings for the prompt
- Searches Pinecone for relevant schemas
- Sends prompt + schemas to OpenAi 1.5 Pro
- Returns generated SQL query

### 3. SQL Query Execution (`/api/run-query`)

- Validates SQL queries (SELECT-only for security)
- Executes queries on MySQL database
- Returns results as JSON
- Stores query history for caching

### 4. SQL Explanation (`/api/explain-sql`)

- Uses OpenAI GPT-4 to explain SQL queries in natural language
- Provides educational insights

### 5. Beautiful Frontend

- Clean dashboard with ShadCN UI components
- Textarea for natural language input
- Editable SQL query display
- Results table with ScrollArea
- Smooth animations with Framer Motion

## 📖 Usage

### 1. Initialize Database Schema

1. Go to `/schema` page
2. Enter your MySQL database name
3. Click "Initialize Schema"
4. Wait for the process to complete

### 2. Generate SQL Queries

1. Go to the main page (`/`)
2. Enter your database name
3. Type your question in natural language
4. Click "Generate SQL"
5. Review and edit the generated SQL if needed
6. Click "Run Query" to execute
7. View results in the table below

## 🛡️ Security Features

- **SQL Injection Protection**: Only SELECT queries are allowed
- **Query Validation**: Dangerous SQL patterns are blocked
- **Input Sanitization**: All inputs are validated and sanitized
- **Environment Variables**: Sensitive data stored securely
