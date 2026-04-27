const margin = { top: 40, right: 110, bottom: 90, left: 90 },
      width = 950 - margin.left - margin.right,
      height = 480 - margin.top - margin.bottom;

const svg = d3.select("#chart")
    .append("svg")
    .attr("width", width + margin.left + margin.right)
    .attr("height", height + margin.top + margin.bottom)
    .style("display", "block")
    .style("margin", "0 auto");

const chartGroup = svg.append("g")
    .attr("transform", `translate(${margin.left},${margin.top})`);

const xAxisGroup = chartGroup.append("g")
    .attr("transform", `translate(0,${height})`);

const yAxisGroup = chartGroup.append("g");

const referenceGroup = chartGroup.append("g");
const violinsGroup = chartGroup.append("g");
const labelsGroup = chartGroup.append("g");

chartGroup.append("text")
    .attr("x", width / 2)
    .attr("y", height + 65)
    .attr("text-anchor", "middle")
    .style("font-family", "Arial, sans-serif")
    .style("font-size", "18px")
    .style("font-weight", "500")
    .style("fill", "#666")
    .text("Number of Tutoring Sessions");

chartGroup.append("text")
    .attr("transform", "rotate(-90)")
    .attr("x", -height / 2)
    .attr("y", -60)
    .attr("text-anchor", "middle")
    .style("font-family", "Arial, sans-serif")
    .style("font-size", "18px")
    .style("font-weight", "500")
    .style("fill", "#666")
    .text("Exam Score");

const tooltip = d3.select("#tooltip")
    .style("position", "absolute")
    .style("background", "rgba(33, 33, 33, 0.95)")
    .style("color", "white")
    .style("padding", "8px 10px")
    .style("border-radius", "6px")
    .style("font-size", "12px")
    .style("line-height", "1.4")
    .style("pointer-events", "none")
    .style("opacity", 0);

let fullData = [];
let selectedTutoringGroup = null;
let currentFilter = "All";

d3.csv("IV_Dataset.csv").then(function(data) {
    data.forEach(d => {
        d.Tutoring_Sessions = +d.Tutoring_Sessions;
        d.Exam_Score = +d.Exam_Score;
    });

    fullData = data;

    updateChart("All");
    updateInsightText("All", null);

    d3.select("#educationFilter").on("change", function() {
        currentFilter = this.value;
        selectedTutoringGroup = null;
        updateChart(currentFilter);
        updateInsightText(currentFilter, null);
    });
});

function getFilteredData(filterValue) {
    if (filterValue === "All") return fullData;
    return fullData.filter(d => d.Parental_Education_Level === filterValue);
}

function buildGroupedData(filteredData) {
    const grouped = d3.group(filteredData, d => d.Tutoring_Sessions);
    const tutoringLevels = Array.from(grouped.keys()).sort((a, b) => a - b);

    return tutoringLevels.map(level => {
        const values = grouped.get(level) || [];
        const scores = values
            .map(d => d.Exam_Score)
            .filter(v => !isNaN(v));

        return {
            session: level,
            values: values,
            scores: scores,
            count: scores.length,
            avg: scores.length ? d3.mean(scores) : 0,
            median: scores.length ? d3.median(scores) : 0,
            min: scores.length ? d3.min(scores) : 0,
            max: scores.length ? d3.max(scores) : 0
        };
    });
}

function getEducationLabel(filterValue) {
    return filterValue === "All" ? "All parental education groups" : filterValue;
}

function kernelDensityEstimator(kernel, X) {
    return function(V) {
        return X.map(x => [x, d3.mean(V, v => kernel(x - v))]);
    };
}

function kernelEpanechnikov(k) {
    return function(v) {
        v = v / k;
        return Math.abs(v) <= 1 ? 0.75 * (1 - v * v) / k : 0;
    };
}

function updateChart(filterValue) {
    const filteredData = getFilteredData(filterValue);
    const groupedData = buildGroupedData(filteredData);

    const validScores = filteredData
        .map(d => d.Exam_Score)
        .filter(v => !isNaN(v));

    const overallAverage = d3.mean(validScores);

    const x = d3.scaleBand()
        .domain(groupedData.map(d => d.session))
        .range([0, width])
        .padding(0.18);

    const y = d3.scaleLinear()
        .domain([50, 100])
        .range([height, 0]);

    xAxisGroup
        .transition()
        .duration(800)
        .call(d3.axisBottom(x));

    yAxisGroup
        .transition()
        .duration(800)
        .call(
            d3.axisLeft(y)
                .tickValues([50, 60, 70, 80, 90, 100])
        );

    xAxisGroup.selectAll("text")
        .style("font-family", "Arial, sans-serif")
        .style("font-size", "14px")
        .style("fill", "#666");

    yAxisGroup.selectAll("text")
        .style("font-family", "Arial, sans-serif")
        .style("font-size", "14px")
        .style("fill", "#666");

    xAxisGroup.select(".domain")
        .attr("stroke", "#cccccc");

    yAxisGroup.select(".domain")
        .attr("stroke", "#cccccc");

    xAxisGroup.selectAll("line")
        .attr("stroke", "#cccccc");

    yAxisGroup.selectAll("line")
        .attr("stroke", "#cccccc");

    referenceGroup.selectAll("*").remove();

    referenceGroup.append("line")
        .attr("x1", 0)
        .attr("x2", width)
        .attr("y1", y(overallAverage))
        .attr("y2", y(overallAverage))
        .attr("stroke", "#666")
        .attr("stroke-width", 1.5)
        .attr("stroke-dasharray", "5,5");

    referenceGroup.append("text")
        .attr("x", width +65)
        .attr("y", y(overallAverage) +18)
        .attr("text-anchor", "end")
        .style("font-family", "Arial, sans-serif")
        .style("font-size", "13px")
        .style("fill", "#555")
        .text(`Overall Avg: ${overallAverage.toFixed(1)}`);

    const kde = kernelDensityEstimator(kernelEpanechnikov(3), y.ticks(45));

    const violinData = groupedData.map(group => {
        const density = group.count >= 5 ? kde(group.scores) : [];
        return {
            ...group,
            density: density,
            maxDensity: density.length ? d3.max(density, d => d[1]) : 0
        };
    });

    const violinShapes = violinsGroup.selectAll(".violin-shape")
        .data(violinData, d => d.session);

    violinShapes.enter()
        .append("path")
        .attr("class", "violin-shape")
        .attr("fill", "#66bb6a")
        .attr("stroke", "#2e7d32")
        .attr("stroke-width", 1.3)
        .merge(violinShapes)
        .transition()
        .duration(900)
        .attr("opacity", d => selectedTutoringGroup !== null && d.session !== selectedTutoringGroup ? 0.25 : 0.65)
        .attr("d", function(d) {
            if (d.count < 5 || d.maxDensity === 0) {
                return "";
            }

            const scaleWidth = d3.scaleLinear()
                .range([0, x.bandwidth() / 2])
                .domain([0, d.maxDensity]);

            return d3.area()
                .x0(p => x(d.session) + x.bandwidth() / 2 - scaleWidth(p[1]))
                .x1(p => x(d.session) + x.bandwidth() / 2 + scaleWidth(p[1]))
                .y(p => y(p[0]))
                .curve(d3.curveCatmullRom)(d.density);
        });

    violinShapes.exit().remove();

    const smallGroupLines = violinsGroup.selectAll(".small-group-line")
        .data(violinData.filter(d => d.count < 5), d => d.session);

    smallGroupLines.enter()
        .append("line")
        .attr("class", "small-group-line")
        .attr("stroke", "#2e7d32")
        .attr("stroke-width", 2)
        .merge(smallGroupLines)
        .transition()
        .duration(900)
        .attr("x1", d => x(d.session) + x.bandwidth() / 2)
        .attr("x2", d => x(d.session) + x.bandwidth() / 2)
        .attr("y1", d => y(d.min))
        .attr("y2", d => y(d.max))
        .attr("opacity", d => selectedTutoringGroup !== null && d.session !== selectedTutoringGroup ? 0.25 : 0.9);

    smallGroupLines.exit().remove();

    const medianLines = labelsGroup.selectAll(".median-line")
        .data(violinData, d => d.session);

    medianLines.enter()
        .append("line")
        .attr("class", "median-line")
        .attr("stroke", "#0f4d1a")
        .attr("stroke-width", 2)
        .merge(medianLines)
        .transition()
        .duration(900)
        .attr("x1", d => x(d.session) + x.bandwidth() * 0.28)
        .attr("x2", d => x(d.session) + x.bandwidth() * 0.72)
        .attr("y1", d => y(d.median))
        .attr("y2", d => y(d.median))
        .attr("opacity", d => selectedTutoringGroup !== null && d.session !== selectedTutoringGroup ? 0.3 : 1);

    medianLines.exit().remove();

    const labels = labelsGroup.selectAll(".median-label")
        .data(violinData, d => d.session);

    labels.enter()
        .append("text")
        .attr("class", "median-label")
        .attr("text-anchor", "middle")
        .style("font-family", "Arial, sans-serif")
        .style("font-size", "13px")
        .style("font-weight", "700")
        .style("fill", "#0f4d1a")
        .merge(labels)
        .transition()
        .duration(900)
        .attr("x", d => x(d.session) + x.bandwidth() / 2)
        .attr("y", d => y(d.median) - 12)
        .text(d => d.median.toFixed(1))
        .attr("opacity", d => selectedTutoringGroup !== null && d.session !== selectedTutoringGroup ? 0.3 : 1);

    labels.exit().remove();

    const hitAreas = violinsGroup.selectAll(".violin-hit")
        .data(violinData, d => d.session);

    hitAreas.enter()
        .append("rect")
        .attr("class", "violin-hit")
        .attr("fill", "transparent")
        .merge(hitAreas)
        .attr("x", d => x(d.session))
        .attr("y", 0)
        .attr("width", x.bandwidth())
        .attr("height", height)
        .on("mouseover", function(event, d) {
            tooltip
                .style("opacity", 1)
                .html(`
                    <strong>Tutoring Sessions:</strong> ${d.session}<br>
                    <strong>Students:</strong> ${d.count}<br>
                    <strong>Average Score:</strong> ${d.avg.toFixed(1)}<br>
                    <strong>Median Score:</strong> ${d.median.toFixed(1)}<br>
                    <strong>Min Score:</strong> ${d.min.toFixed(1)}<br>
                    <strong>Max Score:</strong> ${d.max.toFixed(1)}<br>
                    <strong>Parental Education:</strong> ${getEducationLabel(filterValue)}
                `);

            violinsGroup.selectAll(".violin-shape")
                .attr("opacity", v => {
                    if (selectedTutoringGroup !== null) {
                        return v.session === selectedTutoringGroup ? 0.8 : 0.25;
                    }
                    return v.session === d.session ? 0.85 : 0.35;
                })
                .attr("stroke-width", v => v.session === d.session ? 2 : 1.3);

            labelsGroup.selectAll(".median-label")
                .attr("opacity", l => {
                    if (selectedTutoringGroup !== null) {
                        return l.session === selectedTutoringGroup ? 1 : 0.3;
                    }
                    return l.session === d.session ? 1 : 0.35;
                });

            labelsGroup.selectAll(".median-line")
                .attr("opacity", l => {
                    if (selectedTutoringGroup !== null) {
                        return l.session === selectedTutoringGroup ? 1 : 0.3;
                    }
                    return l.session === d.session ? 1 : 0.35;
                });
        })
        .on("mousemove", function(event) {
            tooltip
                .style("left", (event.pageX + 10) + "px")
                .style("top", (event.pageY - 20) + "px");
        })
        .on("mouseout", function() {
            tooltip.style("opacity", 0);
            applyFocusState();
        })
        .on("click", function(event, d) {
            selectedTutoringGroup = selectedTutoringGroup === d.session ? null : d.session;
            applyFocusState();
            updateInsightText(filterValue, selectedTutoringGroup);
        });

    hitAreas.exit().remove();

    function applyFocusState() {
        violinsGroup.selectAll(".violin-shape")
            .transition()
            .duration(250)
            .attr("opacity", d => selectedTutoringGroup !== null && d.session !== selectedTutoringGroup ? 0.25 : 0.65)
            .attr("stroke-width", d => selectedTutoringGroup !== null && d.session === selectedTutoringGroup ? 2 : 1.3);

        violinsGroup.selectAll(".small-group-line")
            .transition()
            .duration(250)
            .attr("opacity", d => selectedTutoringGroup !== null && d.session !== selectedTutoringGroup ? 0.25 : 0.9)
            .attr("stroke-width", d => selectedTutoringGroup !== null && d.session === selectedTutoringGroup ? 3 : 2);

        labelsGroup.selectAll(".median-label")
            .transition()
            .duration(250)
            .attr("opacity", d => selectedTutoringGroup !== null && d.session !== selectedTutoringGroup ? 0.3 : 1)
            .style("font-size", d => selectedTutoringGroup !== null && d.session === selectedTutoringGroup ? "14px" : "13px");

        labelsGroup.selectAll(".median-line")
            .transition()
            .duration(250)
            .attr("opacity", d => selectedTutoringGroup !== null && d.session !== selectedTutoringGroup ? 0.3 : 1);
    }
}

function updateInsightText(filterValue, focusedSession) {
    const insight = document.getElementById("chartInsight");
    const filteredData = getFilteredData(filterValue);
    const groupedData = buildGroupedData(filteredData);

    let text = "";

    if (focusedSession !== null) {
        const selectedGroup = groupedData.find(d => d.session === focusedSession);

        text = `For <strong>${getEducationLabel(filterValue)}</strong>, students with <strong>${selectedGroup.session}</strong> tutoring sessions have a median exam score of <strong>${selectedGroup.median.toFixed(1)}</strong>, an average score of <strong>${selectedGroup.avg.toFixed(1)}</strong>, and scores range from <strong>${selectedGroup.min.toFixed(1)}</strong> to <strong>${selectedGroup.max.toFixed(1)}</strong>.`;
    } else {
        const highestMedian = groupedData.reduce((a, b) => a.median > b.median ? a : b);
        const lowestMedian = groupedData.reduce((a, b) => a.median < b.median ? a : b);
        const difference = (highestMedian.median - lowestMedian.median).toFixed(1);

        text = `For <strong>${getEducationLabel(filterValue)}</strong>, the median exam score generally increases as tutoring sessions increase. The median rises from <strong>${lowestMedian.median.toFixed(1)}</strong> at <strong>${lowestMedian.session}</strong> sessions to <strong>${highestMedian.median.toFixed(1)}</strong> at <strong>${highestMedian.session}</strong> sessions, a difference of <strong>${difference}</strong> points.`;
    }

    insight.innerHTML = `
        <div class="insight-box">
            <div class="insight-title">Key Insight</div>
            <p class="insight-text">${text}</p>
        </div>
    `;
}