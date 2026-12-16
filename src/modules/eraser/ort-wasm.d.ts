declare module 'onnxruntime-web/wasm' {
  export const env: {
    logLevel: string
    wasm: {
      numThreads: number
      wasmPaths: string
    }
  }
  export const InferenceSession: {
    create(
      buffer: Uint8Array,
      options?: Record<string, unknown>,
    ): Promise<{
      inputNames: readonly string[]
      outputNames: readonly string[]
      run(feeds: Record<string, unknown>): Promise<Record<string, { data: Float32Array | ArrayLike<number> }>>
    }>
  }
  export class Tensor {
    constructor(type: string, data: Float32Array, dims: number[])
  }
}
