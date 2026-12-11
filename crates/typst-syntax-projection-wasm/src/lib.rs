//! WASM bridge for the Typst syntax projection core.
//!
//! This crate exposes [`typst_syntax_projection`] to JavaScript through
//! `wasm-bindgen`. It is a thin adapter: it serializes the core's projection
//! result into UTF-16 code-unit pairs suitable for editor coordinates, passes
//! the caller-owned generation through unchanged, and discloses the parser
//! compatibility identifier on every result.
//!
//! The source text remains the source of truth. The adapter never caches
//! results, generates versions, or rewrites the document.

mod binding;
mod model;

pub use model::{ProjectionNodeDto, ProjectionResultDto};
