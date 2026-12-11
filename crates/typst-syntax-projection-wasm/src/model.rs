//! Target-independent serialization DTOs for the projection bridge.
//!
//! These types are plain `serde` data so their shape can be verified with
//! native unit tests before any WASM build.

use serde::Serialize;

use typst_syntax_projection::{ProjectionNode, ProjectionResult, Utf16Range};

/// Serializes a UTF-16 range as a half-open `[start, end)` pair.
fn serialize_range(range: Utf16Range) -> (usize, usize) {
    (range.start, range.end)
}

/// One projected syntax node in editor-facing coordinates.
#[derive(Debug, Clone, PartialEq, Eq, Serialize)]
pub struct ProjectionNodeDto {
    /// Stable projection kind identifier (see `NodeKind` in the core crate).
    pub kind: u16,
    /// Complete construct, including both delimiters.
    pub source: (usize, usize),
    /// Opening delimiter.
    pub opening: (usize, usize),
    /// Content between delimiters.
    pub content: (usize, usize),
    /// Closing delimiter.
    pub closing: (usize, usize),
}

impl ProjectionNodeDto {
    /// Serializes one core projection node.
    pub fn from_node(node: &ProjectionNode) -> Self {
        let ranges = &node.ranges;
        Self {
            kind: node.kind as u16,
            source: serialize_range(ranges.source_utf16),
            opening: serialize_range(ranges.opening_utf16),
            content: serialize_range(ranges.content_utf16),
            closing: serialize_range(ranges.closing_utf16),
        }
    }
}

/// Serialized projection result for one immutable source snapshot.
#[derive(Debug, Clone, PartialEq, Serialize)]
pub struct ProjectionResultDto {
    /// Caller-owned document generation, passed through unchanged.
    ///
    /// This is a JavaScript-safe number: consumers must pass integer values
    /// within the IEEE-754 safe integer range.
    pub generation: f64,
    /// Parser compatibility identifier of the pinned parser revision.
    pub parser_compat: String,
    /// Nodes ordered by start ascending, then end descending.
    pub nodes: Vec<ProjectionNodeDto>,
}

impl ProjectionResultDto {
    /// Serializes a core projection result without mutating it.
    pub fn from_result(result: &ProjectionResult) -> Self {
        Self {
            generation: result.generation as f64,
            parser_compat: result.parser_compat.to_string(),
            nodes: result
                .nodes
                .iter()
                .map(ProjectionNodeDto::from_node)
                .collect(),
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use typst_syntax_projection::{NodeKind, PARSER_COMPAT, project};

    fn dto(source: &str, generation: u64) -> ProjectionResultDto {
        ProjectionResultDto::from_result(&project(source, generation))
    }

    #[test]
    fn serializes_strong_and_emphasis_shape() {
        let result = dto("*bold* and _em_", 1);

        assert_eq!(result.nodes.len(), 2);

        let strong = &result.nodes[0];
        assert_eq!(strong.kind, NodeKind::Strong as u16);
        assert_eq!(strong.source, (0, 6));
        assert_eq!(strong.opening, (0, 1));
        assert_eq!(strong.content, (1, 5));
        assert_eq!(strong.closing, (5, 6));

        let emphasis = &result.nodes[1];
        assert_eq!(emphasis.kind, NodeKind::Emphasis as u16);
        assert_eq!(emphasis.source, (11, 15));
        assert_eq!(emphasis.content, (12, 14));
    }

    #[test]
    fn passes_generation_through_unchanged() {
        for generation in [0, 1, 42, u64::from(u32::MAX)] {
            let result = dto("plain text", generation);
            assert_eq!(result.generation, generation as f64);
            assert!(result.nodes.is_empty());
        }
    }

    #[test]
    fn discloses_parser_compat() {
        let result = dto("*x*", 0);
        assert_eq!(result.parser_compat, PARSER_COMPAT);
        assert_eq!(result.parser_compat, "typst-syntax/tinymist-v0.15.1");
    }

    #[test]
    fn utf16_ranges_account_for_supplementary_plane() {
        // "*a🌍b*" is 6 UTF-16 code units: the emoji occupies two.
        let result = dto("*a🌍b*", 0);

        assert_eq!(result.nodes.len(), 1);
        let node = &result.nodes[0];
        assert_eq!(node.source, (0, 6));
        assert_eq!(node.opening, (0, 1));
        assert_eq!(node.content, (1, 5));
        assert_eq!(node.closing, (5, 6));
    }

    #[test]
    fn utf16_ranges_handle_crlf() {
        // A construct after a CRLF line ending.
        let result = dto("*a*\r\n_b_", 0);

        assert_eq!(result.nodes.len(), 2);
        // CRLF contributes two UTF-16 code units.
        assert_eq!(result.nodes[0].source, (0, 3));
        assert_eq!(result.nodes[1].source, (5, 8));
    }

    #[test]
    fn serializes_to_expected_json_shape() {
        let result = dto("*x*", 7);
        let json = serde_json::to_value(&result).expect("serialization must succeed");

        let object = json.as_object().expect("result must serialize as object");
        assert_eq!(object.len(), 3);
        assert_eq!(json["generation"], serde_json::json!(7.0));
        assert!(json["parser_compat"].is_string());

        let nodes = json["nodes"].as_array().expect("nodes must be an array");
        let node = &nodes[0];
        let fields = node.as_object().expect("node must serialize as object");
        assert_eq!(fields.len(), 5);
        assert!(fields.contains_key("kind"));
        assert!(fields.contains_key("source"));
        assert!(fields.contains_key("opening"));
        assert!(fields.contains_key("content"));
        assert!(fields.contains_key("closing"));

        let source = node["source"].as_array().expect("range must be a pair");
        assert_eq!(source.len(), 2);
    }

    #[test]
    fn omits_malformed_and_excluded_syntax() {
        let result = dto("*unclosed _em_ `raw` #strong[x]", 0);
        // The unclosed strong and the raw/code contexts are excluded; only
        // the emphasis inside the malformed strong is parser-confirmed.
        assert!(
            result
                .nodes
                .iter()
                .all(|node| node.kind == NodeKind::Emphasis as u16)
        );
    }
}
