export interface ReviewSnippet {
  word: string;
  url: string;
}

export interface TranscriptionItem {
  messageId: string;
  frequency: string;
  streamId?: string;
  stream_id?: string;
  sequenceNumber?: number | null;
  sequence_number?: number | null;
  embeddingDim: number;
  createdAt: string;
  originalText: string;
  correctedText: string;
  reviewSnippets?: ReviewSnippet[];
}

export interface GroupedTranscription {
  groupKey: string;
  frequency: string;
  embeddingDim: number;
  createdAt: string;
  messageIds: string[];
  segmentCount: number;
  originalText: string;
  correctedText: string;
  reviewSnippets: ReviewSnippet[];
}

export interface SearchHit {
  messageId: string;
  frequency: string;
  createdAt: string;
  originalText?: string;
  correctedText: string;
  hybridScore: number;
  bm25Score: number;
  vectorDistance?: number | null;
  reviewSnippets?: ReviewSnippet[];
}
