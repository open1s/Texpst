//! `wasm-bindgen` exports for the projection bridge.
//!
//! The exports are deliberately narrow: one projection entry point and the
//! parser compatibility identifier. There is no adapter-side state, so no
//! call can ever return a stale cached result.

use wasm_bindgen::prelude::*;

use crate::model::ProjectionResultDto;

/// Largest integer exactly representable as an IEEE-754 double.
const MAX_SAFE_GENERATION: f64 = 9_007_199_254_740_991.0;

/// Returns the parser compatibility identifier of the pinned parser revision.
///
/// Consumers must discard any projection result whose `parser_compat` differs
/// from this value instead of interpreting its ranges.
#[wasm_bindgen]
pub fn parser_compat() -> String {
    typst_syntax_projection::PARSER_COMPAT.to_string()
}

/// Projects supported Typst markup from one immutable source snapshot.
///
/// The generation is caller-owned and passed through unchanged; the editor
/// compares it against its current document version to reject stale results.
#[wasm_bindgen]
pub fn project(source: &str, generation: f64) -> Result<JsValue, JsError> {
    let generation = validate_generation(generation).map_err(|error| match error {
        GenerationError::OutOfRange => JsError::new(
            "generation must be a non-negative integer within the JavaScript safe range",
        ),
        GenerationError::NotAnInteger => JsError::new("generation must be an integer"),
    })?;
    let result = typst_syntax_projection::project(source, generation);
    let dto = ProjectionResultDto::from_result(&result);
    serde_wasm_bindgen::to_value(&dto).map_err(JsError::from)
}

/// Rejects generations that are not JavaScript-safe non-negative integers.
fn validate_generation(generation: f64) -> Result<u64, GenerationError> {
    if !generation.is_finite() || !(0.0..=MAX_SAFE_GENERATION).contains(&generation) {
        return Err(GenerationError::OutOfRange);
    }

    if generation.fract() != 0.0 {
        return Err(GenerationError::NotAnInteger);
    }

    Ok(generation as u64)
}

/// Why a generation value was rejected.
///
/// Kept as a plain enum so validation is testable on non-wasm targets;
/// the wasm export maps it to `JsError`.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
enum GenerationError {
    OutOfRange,
    NotAnInteger,
}

#[cfg(test)]
mod tests {
    use super::validate_generation;

    #[test]
    fn accepts_safe_integer_generations() {
        assert_eq!(validate_generation(0.0).ok(), Some(0));
        assert_eq!(validate_generation(42.0).ok(), Some(42));
        assert_eq!(
            validate_generation(9_007_199_254_740_991.0).ok(),
            Some(9_007_199_254_740_991)
        );
    }

    #[test]
    fn rejects_invalid_generations() {
        assert!(validate_generation(-1.0).is_err());
        assert!(validate_generation(1.5).is_err());
        assert!(validate_generation(f64::NAN).is_err());
        assert!(validate_generation(f64::INFINITY).is_err());
        assert!(validate_generation(9_007_199_254_740_992.0).is_err());
    }
}
