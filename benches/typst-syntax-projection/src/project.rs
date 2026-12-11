//! Benchmarks the syntax projection over representative document sizes.

use typst_syntax_projection::{Utf16Index, project};

/// Builds a mixed markup document with the given number of paragraphs.
fn document(paragraphs: usize) -> String {
    let mut text = String::with_capacity(paragraphs * 128);
    for i in 0..paragraphs {
        text.push_str("= Heading ");
        text.push_str(&i.to_string());
        text.push_str("\n\nSome prose with *strong* and _emphasis_ plus ");
        text.push_str("中文文本 and an emoji 😀 before the next line.\n\n");
        text.push_str("A line with `raw` and // a comment and $x^2$ math.\n\n");
    }
    text
}

/// One-screen document, roughly 300 bytes.
#[divan::bench]
fn project_small() {
    let source = document(1);
    black_box(project(&source, 1));
}

/// Multi-page document, roughly 30 KB.
#[divan::bench]
fn project_medium() {
    let source = document(100);
    black_box(project(&source, 1));
}

/// Large document, roughly 300 KB.
#[divan::bench]
fn project_large() {
    let source = document(1000);
    black_box(project(&source, 1));
}

/// UTF-16 index construction for the large document.
#[divan::bench]
fn utf16_index_large() {
    let source = document(1000);
    black_box(Utf16Index::new(&source));
}

fn black_box<T>(value: T) -> T {
    std::hint::black_box(value)
}

fn main() {
    divan::main();
}
