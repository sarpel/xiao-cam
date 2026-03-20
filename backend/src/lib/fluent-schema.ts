import fluentJsonSchema from 'fluent-json-schema';
import type { S as FluentSchemaBuilder } from 'fluent-json-schema';

export const schemaBuilder: FluentSchemaBuilder = fluentJsonSchema as unknown as FluentSchemaBuilder;
