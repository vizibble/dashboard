import { describe, expect, test } from 'bun:test';
import type { Response } from 'express';

import { ApiError, sendData } from '@/lib/core/http';
import { uploadedImageSchema } from '@vizibble/shared/media';

describe('sendData response contracts', () => {
  test('serializes and validates responses against the shared schema', () => {
    let statusCode = 0;
    let responseBody: unknown;
    const response = {
      status(status: number) {
        statusCode = status;

        return this;
      },
      json(body: unknown) {
        responseBody = body;

        return this;
      },
    } as unknown as Response;

    sendData(
      response,
      {
        url: 'https://images.example.com/image.webp',
        emailUrl: 'https://images.example.com/image.jpg',
      },
      200,
      uploadedImageSchema,
    );

    expect(statusCode).toBe(200);
    expect(responseBody).toEqual({
      data: {
        url: 'https://images.example.com/image.webp',
        email_url: 'https://images.example.com/image.jpg',
      },
    });
  });

  test('does not send a success response that violates its shared schema', () => {
    const response = {
      status() {
        throw new Error('Invalid response must not be sent');
      },
    } as unknown as Response;

    expect(() =>
      sendData(response, { url: 'https://images.example.com/image.webp' }, 200, uploadedImageSchema),
    ).toThrow(ApiError);
  });
});
